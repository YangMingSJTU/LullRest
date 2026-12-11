use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter};

use crate::overlay;
use crate::shortcuts;
use crate::state::{
    AppConfig, AppSnapshot, BreakKind, Phase, SuppressReason, TodayStats, EVENT_STATE_CHANGED,
    FULLSCREEN_EXIT_BUFFER_SEC, IDLE_LONG_RESET_SEC, IDLE_SHORT_RESET_SEC,
};
use crate::store;
use crate::system;
use crate::tray;

pub struct SchedulerInner {
    pub config: AppConfig,
    pub phase: Phase,
    pub paused: bool,
    pub pause_remaining_sec: Option<u32>,
    pub suppress_reason: SuppressReason,
    pub fullscreen_deferred_break: bool,
    pub next_blink_sec: u32,
    pub next_break_sec: u32,
    pub short_cycle_count: u32,
    pub monitor_count: usize,
    pub stats: TodayStats,
    pub blink_seq: u64,
    pub phase_generation: u64,
    pub ticks_since_stats_save: u32,
}

impl SchedulerInner {
    pub fn new(config: AppConfig, stats: TodayStats, monitor_count: usize) -> Self {
        let next_blink_sec = config.blink_interval_sec;
        let next_break_sec = config.short_break_interval_min * 60;
        Self {
            config,
            phase: Phase::Idle,
            paused: false,
            pause_remaining_sec: None,
            suppress_reason: SuppressReason::None,
            fullscreen_deferred_break: false,
            next_blink_sec,
            next_break_sec,
            short_cycle_count: 0,
            monitor_count,
            stats,
            blink_seq: 0,
            phase_generation: 0,
            ticks_since_stats_save: 0,
        }
    }

    pub fn next_break_kind(&self) -> BreakKind {
        let n = self.config.long_break_every_n_short.max(1);
        if self.short_cycle_count + 1 >= n {
            BreakKind::Long
        } else {
            BreakKind::Short
        }
    }

    pub fn snapshot(&self) -> AppSnapshot {
        AppSnapshot {
            config: self.config.clone(),
            phase: self.phase.clone(),
            paused: self.paused,
            pause_remaining_sec: self.pause_remaining_sec,
            suppress_reason: self.suppress_reason,
            next_blink_sec: self.next_blink_sec,
            next_break_sec: self.next_break_sec,
            next_break_kind: self.next_break_kind(),
            short_cycle_count: self.short_cycle_count,
            monitor_count: self.monitor_count,
            stats: self.stats.clone(),
        }
    }
}

#[derive(Clone)]
pub struct AppScheduler {
    inner: Arc<Mutex<SchedulerInner>>,
}

impl AppScheduler {
    pub fn new_with_data(config: AppConfig, stats: TodayStats, monitor_count: usize) -> Self {
        Self {
            inner: Arc::new(Mutex::new(SchedulerInner::new(config, stats, monitor_count))),
        }
    }

    pub fn snapshot(&self) -> AppSnapshot {
        self.inner.lock().unwrap().snapshot()
    }

    pub fn persist_stats(&self, app: &AppHandle) {
        let stats = self.inner.lock().unwrap().stats.clone();
        store::save_stats(app, &stats);
    }

    pub fn set_monitor_count(&self, app: &AppHandle, count: usize) {
        if count > 0 {
            self.inner.lock().unwrap().monitor_count = count;
            self.broadcast_and_sync(app, false);
        }
    }

    fn broadcast_and_sync(&self, app: &AppHandle, sync_windows: bool) {
        let snap = self.snapshot();
        if sync_windows {
            overlay::sync_windows_for_phase(app, &snap.phase, snap.config.show_capsule);
            match &snap.phase {
                Phase::Resting { .. } => shortcuts::set_escape_hotkey(app, true),
                _ => shortcuts::set_escape_hotkey(app, false),
            }
        }
        let _ = app.emit(EVENT_STATE_CHANGED, &snap);
        tray::refresh_tray_status(app, &snap);
    }

    pub fn start_ticker(&self, app: AppHandle) {
        let scheduler = self.clone();
        tauri::async_runtime::spawn(async move {
            let mut interval = tokio::time::interval(Duration::from_secs(1));
            loop {
                interval.tick().await;
                scheduler.on_tick(&app);
            }
        });
    }

    fn on_tick(&self, app: &AppHandle) {
        let mut need_sync = false;
        let mut need_save_stats = false;
        let mut schedule_blink_finish: Option<u64> = None;
        let mut schedule_dismiss_finish: Option<u64> = None;

        // Probe OS sensors outside lock
        let today = system::local_date_key();
        let idle_sec = system::idle_seconds();
        let fullscreen_now = system::is_fullscreen_or_dnd_active();

        {
            let mut s = self.inner.lock().unwrap();

            // Roll over daily stats at local midnight
            if s.stats.date != today {
                s.stats = TodayStats {
                    date: today,
                    ..TodayStats::default()
                };
                need_save_stats = true;
            }

            // Periodic persistence every 60s
            s.ticks_since_stats_save += 1;
            if s.ticks_since_stats_save >= 60 {
                s.ticks_since_stats_save = 0;
                need_save_stats = true;
            }

            // Handle manual / timed pause
            if s.paused {
                s.suppress_reason = SuppressReason::None;
                if let Some(rem) = s.pause_remaining_sec {
                    if rem <= 1 {
                        s.paused = false;
                        s.pause_remaining_sec = None;
                    } else {
                        s.pause_remaining_sec = Some(rem - 1);
                    }
                }
                drop(s);
                if need_save_stats {
                    self.persist_stats(app);
                }
                self.broadcast_and_sync(app, false);
                return;
            }

            let in_rest_or_dismiss = matches!(s.phase, Phase::Resting { .. } | Phase::Dismissing { .. });

            // 1. Idle / Lock-screen auto pause & reset (never interrupts an active Rest screen)
            if !in_rest_or_dismiss && s.config.idle_auto_reset && idle_sec >= IDLE_SHORT_RESET_SEC {
                s.suppress_reason = SuppressReason::Idle;
                s.fullscreen_deferred_break = false;
                s.next_break_sec = s.config.short_break_interval_min * 60;
                s.next_blink_sec = s.config.blink_interval_sec;
                if idle_sec >= IDLE_LONG_RESET_SEC {
                    s.short_cycle_count = 0;
                }
                if !matches!(s.phase, Phase::Idle) {
                    s.phase_generation += 1;
                    s.phase = Phase::Idle;
                    need_sync = true;
                }
                drop(s);
                if need_save_stats {
                    self.persist_stats(app);
                }
                self.broadcast_and_sync(app, need_sync);
                return;
            }

            // 2. Fullscreen / presentation / quiet-time DND (never interrupts an active Rest screen)
            if !in_rest_or_dismiss && s.config.fullscreen_dnd && fullscreen_now {
                s.suppress_reason = SuppressReason::Fullscreen;
                s.stats.active_focus_sec += 1;

                let preview_sec = s.config.preview_duration_sec;
                if s.next_break_sec > preview_sec + 1 {
                    s.next_break_sec -= 1;
                } else {
                    s.fullscreen_deferred_break = true;
                }

                if matches!(s.phase, Phase::Preview { .. } | Phase::Blink { .. }) {
                    if matches!(s.phase, Phase::Preview { .. }) {
                        s.fullscreen_deferred_break = true;
                    }
                    s.phase_generation += 1;
                    s.phase = Phase::Idle;
                    need_sync = true;
                }

                drop(s);
                if need_save_stats {
                    self.persist_stats(app);
                }
                self.broadcast_and_sync(app, need_sync);
                return;
            }

            // Leaving fullscreen -> apply a gentle 30s grace buffer if a break was pending
            if s.suppress_reason == SuppressReason::Fullscreen {
                let min_after_exit = s.config.preview_duration_sec + FULLSCREEN_EXIT_BUFFER_SEC;
                if s.fullscreen_deferred_break || s.next_break_sec < min_after_exit {
                    s.next_break_sec = min_after_exit;
                }
                s.fullscreen_deferred_break = false;
            }
            s.suppress_reason = SuppressReason::None;

            // 3. Normal 3-tier scientific rhythm state machine
            let current_phase = s.phase.clone();
            match current_phase {
                Phase::Idle => {
                    s.stats.active_focus_sec += 1;

                    if s.next_break_sec > 0 {
                        s.next_break_sec -= 1;
                    }

                    let preview_sec = s.config.preview_duration_sec;
                    if s.next_break_sec <= preview_sec {
                        let kind = s.next_break_kind();
                        s.phase_generation += 1;
                        if preview_sec > 0 {
                            s.phase = Phase::Preview {
                                kind,
                                remaining_sec: preview_sec,
                                total_sec: preview_sec,
                            };
                        } else {
                            let dur = match kind {
                                BreakKind::Short => s.config.short_break_duration_sec,
                                BreakKind::Long => s.config.long_break_duration_sec,
                            };
                            s.phase = Phase::Resting {
                                kind,
                                remaining_sec: dur,
                                total_sec: dur,
                                elapsed_sec: 0,
                                guard_active: s.config.guard_seconds > 0,
                            };
                        }
                        need_sync = true;
                    } else if s.config.blink_enabled {
                        if s.next_blink_sec > 1 {
                            s.next_blink_sec -= 1;
                        } else {
                            s.next_blink_sec = s.config.blink_interval_sec;
                            s.blink_seq += 1;
                            s.stats.blink_count += 1;
                            s.phase_generation += 1;
                            s.phase = Phase::Blink { seq: s.blink_seq };
                            schedule_blink_finish = Some(s.phase_generation);
                            need_sync = true;
                        }
                    }
                }
                Phase::Blink { .. } => {
                    s.stats.active_focus_sec += 1;
                    if s.next_break_sec > 1 {
                        s.next_break_sec -= 1;
                    }
                }
                Phase::Preview {
                    kind,
                    remaining_sec,
                    total_sec,
                } => {
                    if remaining_sec <= 1 {
                        let dur = match kind {
                            BreakKind::Short => s.config.short_break_duration_sec,
                            BreakKind::Long => s.config.long_break_duration_sec,
                        };
                        s.phase_generation += 1;
                        s.phase = Phase::Resting {
                            kind,
                            remaining_sec: dur,
                            total_sec: dur,
                            elapsed_sec: 0,
                            guard_active: s.config.guard_seconds > 0,
                        };
                        need_sync = true;
                    } else {
                        s.phase = Phase::Preview {
                            kind,
                            remaining_sec: remaining_sec - 1,
                            total_sec,
                        };
                    }
                }
                Phase::Resting {
                    kind,
                    remaining_sec,
                    total_sec,
                    elapsed_sec,
                    ..
                } => {
                    if remaining_sec <= 1 {
                        match kind {
                            BreakKind::Short => {
                                s.stats.short_completed += 1;
                                s.short_cycle_count += 1;
                            }
                            BreakKind::Long => {
                                s.stats.long_completed += 1;
                                s.short_cycle_count = 0;
                            }
                        }
                        s.next_break_sec = s.config.short_break_interval_min * 60;
                        s.next_blink_sec = s.config.blink_interval_sec;
                        s.phase_generation += 1;
                        s.phase = Phase::Dismissing {
                            kind,
                            completed: true,
                        };
                        schedule_dismiss_finish = Some(s.phase_generation);
                        need_sync = true;
                        need_save_stats = true;
                    } else {
                        let new_elapsed = elapsed_sec + 1;
                        let guard_active = new_elapsed < s.config.guard_seconds;
                        s.phase = Phase::Resting {
                            kind,
                            remaining_sec: remaining_sec - 1,
                            total_sec,
                            elapsed_sec: new_elapsed,
                            guard_active,
                        };
                    }
                }
                Phase::Dismissing { .. } => {}
            }
        }

        if need_save_stats {
            self.persist_stats(app);
        }

        if need_sync {
            let count = overlay::ensure_monitor_windows(app);
            if count > 0 {
                self.inner.lock().unwrap().monitor_count = count;
            }
        }

        self.broadcast_and_sync(app, need_sync);

        if let Some(gen) = schedule_blink_finish {
            self.spawn_phase_reset(app.clone(), gen, Duration::from_millis(2000));
        }
        if let Some(gen) = schedule_dismiss_finish {
            self.spawn_phase_reset(app.clone(), gen, Duration::from_millis(850));
        }
    }

    fn spawn_phase_reset(&self, app: AppHandle, expected_gen: u64, delay: Duration) {
        let scheduler = self.clone();
        tauri::async_runtime::spawn(async move {
            tokio::time::sleep(delay).await;
            let changed = {
                let mut s = scheduler.inner.lock().unwrap();
                if s.phase_generation == expected_gen {
                    s.phase = Phase::Idle;
                    true
                } else {
                    false
                }
            };
            if changed {
                scheduler.broadcast_and_sync(&app, true);
            }
        });
    }

    pub fn trigger_blink(&self, app: &AppHandle) {
        let count = overlay::ensure_monitor_windows(app);
        let gen_opt = {
            let mut s = self.inner.lock().unwrap();
            if count > 0 {
                s.monitor_count = count;
            }
            if matches!(s.phase, Phase::Resting { .. }) {
                None
            } else {
                s.blink_seq += 1;
                s.stats.blink_count += 1;
                s.phase_generation += 1;
                s.phase = Phase::Blink { seq: s.blink_seq };
                Some(s.phase_generation)
            }
        };

        if let Some(gen) = gen_opt {
            self.broadcast_and_sync(app, true);
            self.spawn_phase_reset(app.clone(), gen, Duration::from_millis(2000));
        }
    }

    pub fn trigger_preview(&self, app: &AppHandle, kind: BreakKind) {
        let count = overlay::ensure_monitor_windows(app);
        {
            let mut s = self.inner.lock().unwrap();
            if count > 0 {
                s.monitor_count = count;
            }
            s.paused = false;
            s.pause_remaining_sec = None;
            s.suppress_reason = SuppressReason::None;
            let preview_sec = s.config.preview_duration_sec;
            s.phase_generation += 1;
            s.phase = Phase::Preview {
                kind,
                remaining_sec: preview_sec,
                total_sec: preview_sec,
            };
        }
        self.broadcast_and_sync(app, true);
    }

    pub fn trigger_rest_now(&self, app: &AppHandle, kind: BreakKind) {
        let count = overlay::ensure_monitor_windows(app);
        {
            let mut s = self.inner.lock().unwrap();
            if count > 0 {
                s.monitor_count = count;
            }
            s.paused = false;
            s.pause_remaining_sec = None;
            s.suppress_reason = SuppressReason::None;
            let dur = match kind {
                BreakKind::Short => s.config.short_break_duration_sec,
                BreakKind::Long => s.config.long_break_duration_sec,
            };
            s.phase_generation += 1;
            s.phase = Phase::Resting {
                kind,
                remaining_sec: dur,
                total_sec: dur,
                elapsed_sec: 0,
                guard_active: s.config.guard_seconds > 0,
            };
        }
        self.broadcast_and_sync(app, true);
    }

    pub fn snooze(&self, app: &AppHandle) {
        let mut dismiss_gen: Option<u64> = None;
        let mut changed = false;

        {
            let mut s = self.inner.lock().unwrap();
            let snooze_sec = s.config.snooze_duration_min * 60;
            match s.phase {
                Phase::Preview { .. } => {
                    s.next_break_sec = snooze_sec;
                    s.phase_generation += 1;
                    s.phase = Phase::Idle;
                    changed = true;
                }
                Phase::Resting {
                    kind, guard_active, ..
                } => {
                    if !s.config.strict_mode && !guard_active {
                        s.next_break_sec = snooze_sec;
                        s.phase_generation += 1;
                        s.phase = Phase::Dismissing {
                            kind,
                            completed: false,
                        };
                        dismiss_gen = Some(s.phase_generation);
                        changed = true;
                    }
                }
                _ => {}
            }
        }

        if changed {
            self.broadcast_and_sync(app, true);
        }
        if let Some(gen) = dismiss_gen {
            self.spawn_phase_reset(app.clone(), gen, Duration::from_millis(850));
        }
    }

    pub fn skip_rest(&self, app: &AppHandle, force: bool) {
        let mut dismiss_gen: Option<u64> = None;
        let mut changed = false;

        {
            let mut s = self.inner.lock().unwrap();
            match s.phase {
                Phase::Resting {
                    kind, guard_active, ..
                } => {
                    if force || (!s.config.strict_mode && !guard_active) {
                        match kind {
                            BreakKind::Short => {
                                s.stats.short_skipped += 1;
                                s.short_cycle_count += 1;
                            }
                            BreakKind::Long => {
                                s.stats.long_skipped += 1;
                                s.short_cycle_count = 0;
                            }
                        }
                        s.next_break_sec = s.config.short_break_interval_min * 60;
                        s.next_blink_sec = s.config.blink_interval_sec;
                        s.phase_generation += 1;
                        s.phase = Phase::Dismissing {
                            kind,
                            completed: false,
                        };
                        dismiss_gen = Some(s.phase_generation);
                        changed = true;
                    }
                }
                Phase::Preview { kind, .. } => {
                    match kind {
                        BreakKind::Short => {
                            s.stats.short_skipped += 1;
                            s.short_cycle_count += 1;
                        }
                        BreakKind::Long => {
                            s.stats.long_skipped += 1;
                            s.short_cycle_count = 0;
                        }
                    }
                    s.next_break_sec = s.config.short_break_interval_min * 60;
                    s.phase_generation += 1;
                    s.phase = Phase::Idle;
                    changed = true;
                }
                _ => {}
            }
        }

        if changed {
            self.persist_stats(app);
            self.broadcast_and_sync(app, true);
        }
        if let Some(gen) = dismiss_gen {
            self.spawn_phase_reset(app.clone(), gen, Duration::from_millis(850));
        }
    }

    pub fn extend_rest(&self, app: &AppHandle, extra_sec: u32) {
        let changed = {
            let mut s = self.inner.lock().unwrap();
            if let Phase::Resting {
                kind,
                remaining_sec,
                total_sec,
                elapsed_sec,
                guard_active,
            } = s.phase
            {
                s.phase = Phase::Resting {
                    kind,
                    remaining_sec: remaining_sec + extra_sec,
                    total_sec: total_sec + extra_sec,
                    elapsed_sec,
                    guard_active,
                };
                true
            } else {
                false
            }
        };

        if changed {
            self.broadcast_and_sync(app, false);
        }
    }

    pub fn toggle_pause(&self, app: &AppHandle) {
        let mut need_sync = false;
        {
            let mut s = self.inner.lock().unwrap();
            s.paused = !s.paused;
            s.pause_remaining_sec = None;
            if s.paused && !matches!(s.phase, Phase::Idle) {
                s.phase_generation += 1;
                s.phase = Phase::Idle;
                need_sync = true;
            }
        }
        self.broadcast_and_sync(app, need_sync);
    }

    pub fn pause_for_minutes(&self, app: &AppHandle, minutes: Option<u32>) {
        let mut need_sync = false;
        {
            let mut s = self.inner.lock().unwrap();
            s.paused = true;
            s.pause_remaining_sec = minutes.map(|m| m * 60);
            if !matches!(s.phase, Phase::Idle) {
                s.phase_generation += 1;
                s.phase = Phase::Idle;
                need_sync = true;
            }
        }
        self.broadcast_and_sync(app, need_sync);
    }

    pub fn resume(&self, app: &AppHandle) {
        {
            let mut s = self.inner.lock().unwrap();
            s.paused = false;
            s.pause_remaining_sec = None;
        }
        self.broadcast_and_sync(app, false);
    }

    pub fn update_config(&self, app: &AppHandle, mut new_config: AppConfig) {
        new_config.enforce_scientific_rhythm();
        store::save_config(app, &new_config);
        {
            let mut s = self.inner.lock().unwrap();
            s.config = new_config;
        }
        self.broadcast_and_sync(app, false);
    }
}
