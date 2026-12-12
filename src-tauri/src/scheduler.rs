use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime};
use tauri::{AppHandle, Emitter, Manager};

use crate::debug::DebugHub;
use crate::fsm::{FsmCore, StateEvent, TransitionEffects};
use crate::overlay;
use crate::shortcuts;
use crate::state::{
    lock_or_recover, AppConfig, AppSnapshot, BreakKind, Phase, TodayStats, EVENT_STATE_CHANGED,
    EVENT_STATE_TRANSITION, WAKE_SHORT_RESET_SEC,
};
use crate::store;
use crate::system;
use crate::tray;

#[derive(Clone)]
pub struct AppScheduler {
    inner: Arc<Mutex<FsmCore>>,
}

impl AppScheduler {
    pub fn new_with_data(config: AppConfig, stats: TodayStats, monitor_count: usize) -> Self {
        Self {
            inner: Arc::new(Mutex::new(FsmCore::new(config, stats, monitor_count))),
        }
    }

    pub fn snapshot(&self) -> AppSnapshot {
        lock_or_recover(&self.inner).snapshot()
    }

    pub fn persist_stats(&self, app: &AppHandle) {
        let stats = {
            let mut core = lock_or_recover(&self.inner);
            core.stats_dirty = false;
            core.stats.clone()
        };
        store::save_stats(app, &stats);
    }

    pub fn set_monitor_count(&self, app: &AppHandle, count: usize) {
        self.dispatch(app, StateEvent::UpdateMonitorCount(count));
    }

    /// Single authoritative mutation & notification entry point.
    pub fn dispatch(&self, app: &AppHandle, event: StateEvent) {
        let (fx, mut snap) = {
            let mut core = lock_or_recover(&self.inner);
            let fx = core.reduce(event);
            let snap = core.snapshot();
            (fx, snap)
        };

        self.apply_effects(app, fx, &mut snap);
    }

    fn apply_effects(&self, app: &AppHandle, fx: TransitionEffects, snap: &mut AppSnapshot) {
        if fx.ensure_monitors {
            let count = overlay::ensure_monitor_windows(app);
            if count > 0 && count != snap.monitor_count {
                let mut core = lock_or_recover(&self.inner);
                core.monitor_count = count;
                snap.monitor_count = count;
            }
        }

        if fx.persist_config {
            store::save_config(app, &snap.config);
        }
        if fx.persist_stats {
            store::save_stats(app, &snap.stats);
        }

        if let Some(enable) = fx.escape_hotkey {
            shortcuts::set_escape_hotkey(app, enable);
        }

        if fx.sync_windows {
            overlay::sync_windows_for_phase(app, &snap.phase, snap.config.show_capsule);
        }

        self.emit_snapshot_targeted(app, snap, fx.sync_windows);

        if let Some(tr) = fx.transition {
            println!(
                "[LullRest][FSM] {:?} -> {:?} ({})",
                tr.from, tr.to, tr.reason
            );
            if let Some(dbg) = app.try_state::<DebugHub>() {
                dbg.record_transition(app, &tr);
            }
            if let Some(win) = app.get_webview_window("main") {
                if win.is_visible().unwrap_or(false) {
                    let _ = win.emit(EVENT_STATE_TRANSITION, &tr);
                }
            }
        }

        tray::refresh_tray_status(app, snap);

        if let Some(gen) = fx.schedule_blink_finish {
            self.spawn_delayed_event(
                app.clone(),
                Duration::from_millis(2000),
                StateEvent::FinishBlink { gen },
            );
        }
        if let Some(gen) = fx.schedule_dismiss_finish {
            self.spawn_delayed_event(
                app.clone(),
                Duration::from_millis(850),
                StateEvent::FinishDismiss { gen },
            );
        }
    }

    /// Push snapshots only to visible or active-phase windows so hidden WebViews stay idle.
    fn emit_snapshot_targeted(&self, app: &AppHandle, snap: &AppSnapshot, force_aux: bool) {
        let overlay_active = force_aux || !matches!(snap.phase, Phase::Idle);
        let capsule_active = force_aux || matches!(snap.phase, Phase::Preview { .. });

        for (label, win) in app.webview_windows() {
            let should_emit = if label == "main" || label == "tray-menu" {
                win.is_visible().unwrap_or(false)
            } else if label.starts_with("overlay-") {
                overlay_active
            } else if label.starts_with("capsule-") {
                capsule_active
            } else {
                false
            };

            if should_emit {
                let _ = win.emit(EVENT_STATE_CHANGED, snap);
            }
        }
    }

    fn spawn_delayed_event(&self, app: AppHandle, delay: Duration, event: StateEvent) {
        let scheduler = self.clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(delay).await;
            scheduler.dispatch(&app, event);
        });
    }

    pub fn start_ticker(&self, app: AppHandle) {
        let scheduler = self.clone();
        tauri::async_runtime::spawn(async move {
            let mut interval = tokio::time::interval(Duration::from_secs(1));
            let mut last_wall = SystemTime::now();
            loop {
                interval.tick().await;
                let now = SystemTime::now();
                let jumped_sec = now
                    .duration_since(last_wall)
                    .map(|d| d.as_secs())
                    .unwrap_or(1);
                last_wall = now;

                let today = system::local_date_key();
                if jumped_sec >= WAKE_SHORT_RESET_SEC as u64 {
                    scheduler.dispatch(
                        &app,
                        StateEvent::SystemWake {
                            today: today.clone(),
                            slept_sec: jumped_sec.min(u32::MAX as u64) as u32,
                        },
                    );
                }

                // Probe OS sensors outside the FSM mutex lock
                let idle_sec = system::idle_seconds();
                let fullscreen_now = system::is_fullscreen_or_dnd_active();
                let screen_locked = system::is_screen_locked();

                if let Some(dbg) = app.try_state::<DebugHub>() {
                    if dbg.is_enabled() {
                        let (fg_class, fg_title) = system::foreground_window_info();
                        dbg.record_sensors(
                            &app,
                            idle_sec,
                            fullscreen_now,
                            screen_locked,
                            fg_class,
                            fg_title,
                        );
                    }
                }

                scheduler.dispatch(
                    &app,
                    StateEvent::Tick {
                        today,
                        idle_sec,
                        fullscreen_now,
                        screen_locked,
                    },
                );
            }
        });
    }

    pub fn trigger_blink(&self, app: &AppHandle, trial: bool) {
        self.dispatch(app, StateEvent::TriggerBlink { trial });
    }

    pub fn trigger_preview(&self, app: &AppHandle, kind: BreakKind, trial: bool) {
        self.dispatch(app, StateEvent::TriggerPreview { kind, trial });
    }

    pub fn trigger_rest_now(&self, app: &AppHandle, kind: BreakKind, trial: bool) {
        self.dispatch(app, StateEvent::TriggerRest { kind, trial });
    }

    pub fn skip_rest(&self, app: &AppHandle, force: bool) {
        self.dispatch(app, StateEvent::SkipRest { force });
    }

    pub fn extend_rest(&self, app: &AppHandle, extra_sec: u32) {
        self.dispatch(app, StateEvent::ExtendRest { extra_sec });
    }

    pub fn toggle_pause(&self, app: &AppHandle) {
        self.dispatch(app, StateEvent::TogglePause);
    }

    pub fn resume(&self, app: &AppHandle) {
        self.dispatch(app, StateEvent::Resume);
    }

    pub fn reset_timer(&self, app: &AppHandle) {
        self.dispatch(app, StateEvent::ResetTimer);
    }

    pub fn fast_forward(&self, app: &AppHandle, break_sec: Option<u32>, blink_sec: Option<u32>) {
        self.dispatch(
            app,
            StateEvent::FastForward {
                break_sec,
                blink_sec,
            },
        );
    }

    pub fn update_config(&self, app: &AppHandle, new_config: AppConfig) {
        self.dispatch(app, StateEvent::UpdateConfig(new_config));
    }

    pub fn update_pause_shortcut(&self, app: &AppHandle, spec: String) -> Result<String, String> {
        let canonical = shortcuts::register_pause_shortcut(app, &spec)?;
        self.dispatch(app, StateEvent::UpdatePauseShortcut(canonical.clone()));
        Ok(canonical)
    }
}
