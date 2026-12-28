use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime};
use tauri::{AppHandle, Manager};

use crate::debug::DebugHub;
use crate::fsm::{FsmCore, StateEvent, TransitionEffects};
use crate::platform;
use crate::state::{
    lock_or_recover, AppConfig, AppSnapshot, BreakKind, RuntimeState, ScheduledReminder,
    TodayStats, WAKE_SHORT_RESET_SEC,
};
use crate::store;
use crate::system;

#[derive(Clone)]
pub struct AppScheduler {
    inner: Arc<Mutex<FsmCore>>,
}

impl AppScheduler {
    pub fn new_with_data(
        config: AppConfig,
        stats: TodayStats,
        runtime_state: Option<RuntimeState>,
        monitor_count: usize,
    ) -> Self {
        let mut core = FsmCore::new(config, stats, monitor_count);
        if let Some(rt) = runtime_state {
            core.restore_runtime_state(rt, system::now_epoch_ms(), &system::local_date_key());
        }
        Self {
            inner: Arc::new(Mutex::new(core)),
        }
    }

    pub fn snapshot(&self) -> AppSnapshot {
        lock_or_recover(&self.inner).snapshot()
    }

    #[allow(dead_code)]
    pub fn upcoming_reminders(&self, count: usize) -> Vec<ScheduledReminder> {
        lock_or_recover(&self.inner).compute_upcoming_reminders(system::now_epoch_ms(), count)
    }

    pub fn persist_stats(&self, app: &AppHandle) {
        let stats = {
            let mut core = lock_or_recover(&self.inner);
            core.stats_dirty = false;
            core.stats.clone()
        };
        store::save_stats(app, &stats);
    }

    pub fn persist_runtime_state(&self, app: &AppHandle) {
        let rt = {
            let core = lock_or_recover(&self.inner);
            core.to_runtime_state(system::now_epoch_ms())
        };
        store::save_runtime_state(app, &rt);
    }

    #[allow(dead_code)]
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
            let count = platform::ensure_monitors(app);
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
        if fx.persist_runtime {
            let rt = {
                let core = lock_or_recover(&self.inner);
                core.to_runtime_state(system::now_epoch_ms())
            };
            store::save_runtime_state(app, &rt);
        }

        platform::apply_effects(app, &fx, snap);
        platform::emit_snapshot(app, snap, fx.sync_windows);

        if let Some(tr) = fx.transition {
            println!(
                "[LullRest][FSM] {:?} -> {:?} ({})",
                tr.from, tr.to, tr.reason
            );
            if let Some(dbg) = app.try_state::<DebugHub>() {
                dbg.record_transition(app, &tr);
            }
            platform::emit_transition(app, &tr);
        }

        platform::refresh_status_surface(app, snap);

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

                let debug_enabled = app
                    .try_state::<DebugHub>()
                    .map(|d| d.is_enabled())
                    .unwrap_or(false);
                let sensors = platform::poll_sensors(&app, debug_enabled);

                if debug_enabled {
                    if let Some(dbg) = app.try_state::<DebugHub>() {
                        dbg.record_sensors(
                            &app,
                            sensors.idle_sec,
                            sensors.fullscreen_now || sensors.system_dnd,
                            sensors.screen_locked,
                            sensors.foreground_class,
                            sensors.foreground_title,
                        );
                    }
                }

                scheduler.dispatch(
                    &app,
                    StateEvent::Tick {
                        today,
                        idle_sec: sensors.idle_sec,
                        fullscreen_now: sensors.fullscreen_now,
                        screen_locked: sensors.screen_locked,
                        system_dnd: sensors.system_dnd,
                    },
                );
            }
        });
    }

    #[allow(dead_code)]
    pub fn reconcile_elapsed(&self, app: &AppHandle, wall_elapsed_sec: u32, screen_off_sec: u32) {
        self.dispatch(
            app,
            StateEvent::ReconcileElapsed {
                today: system::local_date_key(),
                wall_elapsed_sec,
                screen_off_sec,
            },
        );
    }

    #[allow(dead_code)]
    pub fn complete_onboarding(&self, app: &AppHandle) {
        self.dispatch(app, StateEvent::CompleteOnboarding);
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

    pub fn postpone_break(&self, app: &AppHandle) {
        self.dispatch(app, StateEvent::PostponeBreak);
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

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    pub fn update_pause_shortcut(&self, app: &AppHandle, spec: String) -> Result<String, String> {
        let canonical = crate::platform::desktop::shortcuts::register_pause_shortcut(app, &spec)?;
        self.dispatch(app, StateEvent::UpdatePauseShortcut(canonical.clone()));
        Ok(canonical)
    }
}
