//! Pure, deterministic Finite State Machine (FSM) for LullRest.
//! Zero Tauri / OS I/O side effects inside `reduce`: every state mutation returns
//! explicit `TransitionEffects` for the central dispatcher to apply.

use crate::state::{
    AppConfig, AppSnapshot, BreakKind, GlobalStatus, Phase, PostponeInfo, RuntimeState,
    ScheduledReminder, StateTransition, SuppressReason, TodayStats, FULLSCREEN_EXIT_BUFFER_SEC,
    FULLSCREEN_IDLE_FALLBACK_SEC, IDLE_FREEZE_SEC, IDLE_NATURAL_RESET_SEC, LOCK_LONG_RESET_SEC,
    LOCK_SHORT_RESET_SEC, POSTPONE_LONG_SEC, POSTPONE_SHORT_SEC, SKIP_HOLD_TIERS_MS,
    WAKE_LONG_RESET_SEC, WAKE_SHORT_RESET_SEC,
};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum SuppressKind {
    Fullscreen,
    SystemDnd,
    Idle,
}

/// Strictly mutually exclusive machine state — impossible states are unrepresentable.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum MachineState {
    Active,
    Paused,
    Suppressed(SuppressKind),
    Blink {
        seq: u64,
        trial: bool,
    },
    Preview {
        kind: BreakKind,
        remaining_sec: u32,
        total_sec: u32,
        trial: bool,
    },
    Resting {
        kind: BreakKind,
        remaining_sec: u32,
        total_sec: u32,
        elapsed_sec: u32,
        guard_active: bool,
        trial: bool,
    },
    Dismissing {
        kind: BreakKind,
        completed: bool,
        trial: bool,
    },
}

impl MachineState {
    pub fn global_status(&self) -> GlobalStatus {
        match self {
            MachineState::Active | MachineState::Blink { .. } | MachineState::Dismissing { .. } => {
                GlobalStatus::Active
            }
            MachineState::Paused => GlobalStatus::Paused,
            MachineState::Suppressed(SuppressKind::Fullscreen) => GlobalStatus::FullscreenDnd,
            MachineState::Suppressed(SuppressKind::SystemDnd) => GlobalStatus::SystemDnd,
            MachineState::Suppressed(SuppressKind::Idle) => GlobalStatus::IdlePaused,
            MachineState::Preview { .. } => GlobalStatus::Preview,
            MachineState::Resting { .. } => GlobalStatus::Resting,
        }
    }

    pub fn is_trial(&self) -> bool {
        match self {
            MachineState::Blink { trial, .. }
            | MachineState::Preview { trial, .. }
            | MachineState::Resting { trial, .. }
            | MachineState::Dismissing { trial, .. } => *trial,
            _ => false,
        }
    }

    pub fn is_resting(&self) -> bool {
        matches!(self, MachineState::Resting { .. })
    }

    pub fn to_phase(&self) -> Phase {
        match *self {
            MachineState::Active | MachineState::Paused | MachineState::Suppressed(_) => {
                Phase::Idle
            }
            MachineState::Blink { seq, trial } => Phase::Blink { seq, trial },
            MachineState::Preview {
                kind,
                remaining_sec,
                total_sec,
                trial,
            } => Phase::Preview {
                kind,
                remaining_sec,
                total_sec,
                trial,
                can_postpone: false,
                postpone_sec: 0,
            },
            MachineState::Resting {
                kind,
                remaining_sec,
                total_sec,
                elapsed_sec,
                guard_active,
                trial,
            } => Phase::Resting {
                kind,
                remaining_sec,
                total_sec,
                elapsed_sec,
                guard_active,
                trial,
            },
            MachineState::Dismissing {
                kind,
                completed,
                trial,
            } => Phase::Dismissing {
                kind,
                completed,
                trial,
            },
        }
    }

    fn window_mode_tag(&self) -> u8 {
        match self {
            MachineState::Active | MachineState::Paused | MachineState::Suppressed(_) => 0,
            MachineState::Blink { .. } => 1,
            MachineState::Preview { .. } => 2,
            MachineState::Resting { .. } => 3,
            MachineState::Dismissing { .. } => 4,
        }
    }
}

#[derive(Debug, Clone)]
pub enum StateEvent {
    Tick {
        today: String,
        idle_sec: u32,
        fullscreen_now: bool,
        screen_locked: bool,
        system_dnd: bool,
    },
    SystemWake {
        today: String,
        slept_sec: u32,
    },
    #[allow(dead_code)]
    ReconcileElapsed {
        today: String,
        wall_elapsed_sec: u32,
        screen_off_sec: u32,
    },
    TogglePause,
    Resume,
    ResetTimer,
    TriggerBlink {
        trial: bool,
    },
    TriggerPreview {
        kind: BreakKind,
        trial: bool,
    },
    TriggerRest {
        kind: BreakKind,
        trial: bool,
    },
    SkipRest {
        #[allow(dead_code)]
        force: bool,
    },
    ExtendRest {
        extra_sec: u32,
    },
    PostponeBreak,
    FinishBlink {
        gen: u64,
    },
    FinishDismiss {
        gen: u64,
    },
    UpdateConfig(AppConfig),
    #[allow(dead_code)]
    UpdatePauseShortcut(String),
    #[allow(dead_code)]
    UpdateMonitorCount(usize),
    #[allow(dead_code)]
    CompleteOnboarding,
    FastForward {
        break_sec: Option<u32>,
        blink_sec: Option<u32>,
    },
}

#[derive(Debug, Default)]
pub struct TransitionEffects {
    pub ensure_monitors: bool,
    pub sync_windows: bool,
    pub escape_hotkey: Option<bool>,
    pub persist_config: bool,
    pub persist_stats: bool,
    pub persist_runtime: bool,
    pub notify_break: Option<BreakKind>,
    pub schedule_blink_finish: Option<u64>,
    pub schedule_dismiss_finish: Option<u64>,
    pub transition: Option<StateTransition>,
}

pub struct FsmCore {
    pub config: AppConfig,
    pub state: MachineState,
    pub paused_before_trial: bool,
    pub fullscreen_deferred_break: bool,
    pub next_blink_sec: u32,
    pub next_break_sec: u32,
    pub short_cycle_count: u32,
    pub monitor_count: usize,
    pub stats: TodayStats,
    pub stats_dirty: bool,
    pub blink_seq: u64,
    pub chime_seq: u64,
    pub phase_generation: u64,
    pub ticks_since_stats_save: u32,
    pub lock_away_sec: u32,
    pub last_idle_sec: u32,
    pub focus_counted_while_idle_sec: u32,
    /// One-shot postpone already consumed for the pending break.
    pub postpone_used: bool,
    /// Consecutive skips since the last completed rest / natural away reset; drives hold friction.
    pub consecutive_skips: u32,
}

impl FsmCore {
    pub fn new(mut config: AppConfig, stats: TodayStats, monitor_count: usize) -> Self {
        config.enforce_scientific_rhythm();
        let next_blink_sec = config.blink_interval_sec;
        let next_break_sec = config.short_break_interval_min * 60;
        let initial_state = if config.onboarding_completed {
            MachineState::Active
        } else {
            MachineState::Paused
        };
        Self {
            config,
            state: initial_state,
            paused_before_trial: false,
            fullscreen_deferred_break: false,
            next_blink_sec,
            next_break_sec,
            short_cycle_count: 0,
            monitor_count: monitor_count.max(1),
            stats,
            stats_dirty: false,
            blink_seq: 0,
            chime_seq: 0,
            phase_generation: 0,
            ticks_since_stats_save: 0,
            lock_away_sec: 0,
            last_idle_sec: 0,
            focus_counted_while_idle_sec: 0,
            postpone_used: false,
            consecutive_skips: 0,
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
        let status = self.state.global_status();
        let paused = matches!(self.state, MachineState::Paused);
        let suppress_reason = match self.state {
            MachineState::Suppressed(SuppressKind::Fullscreen) => SuppressReason::Fullscreen,
            MachineState::Suppressed(SuppressKind::SystemDnd) => SuppressReason::SystemDnd,
            MachineState::Suppressed(SuppressKind::Idle) => SuppressReason::Idle,
            _ => SuppressReason::None,
        };

        let mut phase = self.state.to_phase();
        if let Phase::Preview {
            kind,
            trial,
            ref mut can_postpone,
            ref mut postpone_sec,
            ..
        } = phase
        {
            *can_postpone = trial || !self.postpone_used;
            *postpone_sec = Self::postpone_sec_for(kind);
        }

        AppSnapshot {
            config: self.config.clone(),
            status,
            is_trial: self.state.is_trial(),
            phase,
            paused,
            pause_remaining_sec: None,
            suppress_reason,
            next_blink_sec: self.next_blink_sec,
            next_break_sec: self.next_break_sec,
            next_break_kind: self.next_break_kind(),
            short_cycle_count: self.short_cycle_count,
            monitor_count: self.monitor_count,
            chime_seq: self.chime_seq,
            stats: self.stats.clone(),
            postponed: self.postponed_info(),
            skip_hold_ms: self.skip_hold_ms(),
        }
    }

    pub fn postpone_sec_for(kind: BreakKind) -> u32 {
        match kind {
            BreakKind::Short => POSTPONE_SHORT_SEC,
            BreakKind::Long => POSTPONE_LONG_SEC,
        }
    }

    /// Hold-to-skip duration escalating with consecutive skips: 1.5s -> 3s -> 5s (cap).
    pub fn skip_hold_ms(&self) -> u32 {
        let idx = (self.consecutive_skips as usize).min(SKIP_HOLD_TIERS_MS.len() - 1);
        SKIP_HOLD_TIERS_MS[idx]
    }

    /// Countdown for a postponed break; present while the user is working through the postpone
    /// window (Active / Blink) and during the final preview, hidden while frozen or paused.
    pub fn postponed_info(&self) -> Option<PostponeInfo> {
        if !self.postpone_used {
            return None;
        }
        let kind = self.next_break_kind();
        let total_sec = Self::postpone_sec_for(kind);
        match self.state {
            MachineState::Active | MachineState::Blink { trial: false, .. } => Some(PostponeInfo {
                kind,
                remaining_sec: self.next_break_sec,
                total_sec,
            }),
            MachineState::Preview {
                kind,
                remaining_sec,
                trial: false,
                ..
            } => Some(PostponeInfo {
                kind,
                remaining_sec,
                total_sec: Self::postpone_sec_for(kind),
            }),
            _ => None,
        }
    }

    /// Restart the full 20-minute countdown for the next break; also re-arms the one-shot postpone.
    fn reset_break_countdown(&mut self) {
        self.next_break_sec = self.config.short_break_interval_min * 60;
        self.postpone_used = false;
    }

    pub fn to_runtime_state(&self, now_epoch_ms: u64) -> RuntimeState {
        RuntimeState {
            date: self.stats.date.clone(),
            next_break_sec: self.next_break_sec,
            next_blink_sec: self.next_blink_sec,
            short_cycle_count: self.short_cycle_count,
            paused: matches!(self.state, MachineState::Paused),
            saved_at_epoch_ms: now_epoch_ms,
            postpone_used: self.postpone_used,
            consecutive_skips: self.consecutive_skips,
        }
    }

    /// Restores persisted mobile countdown state on cold restart if still fresh.
    pub fn restore_runtime_state(&mut self, rt: RuntimeState, now_epoch_ms: u64, today: &str) {
        self.rollover_date_if_needed(today);
        if !self.config.onboarding_completed {
            self.state = MachineState::Paused;
            return;
        }
        let full_break = self.config.short_break_interval_min * 60;
        let full_blink = self.config.blink_interval_sec;
        let carried_skips = if rt.date == today {
            rt.consecutive_skips
        } else {
            0
        };

        if rt.paused {
            self.next_break_sec = rt.next_break_sec.clamp(1, full_break);
            self.next_blink_sec = rt.next_blink_sec.clamp(1, full_blink);
            self.short_cycle_count = rt
                .short_cycle_count
                .min(self.config.long_break_every_n_short.saturating_sub(1));
            self.postpone_used = rt.postpone_used;
            self.consecutive_skips = carried_skips;
            self.state = MachineState::Paused;
            return;
        }

        let elapsed_sec = now_epoch_ms
            .saturating_sub(rt.saved_at_epoch_ms)
            .checked_div(1000)
            .unwrap_or(0)
            .min(u32::MAX as u64) as u32;

        if elapsed_sec >= LOCK_LONG_RESET_SEC {
            self.next_break_sec = full_break;
            self.next_blink_sec = full_blink;
            self.short_cycle_count = 0;
            self.postpone_used = false;
            self.consecutive_skips = 0;
        } else if elapsed_sec >= LOCK_SHORT_RESET_SEC {
            self.next_break_sec = full_break;
            self.next_blink_sec = full_blink;
            self.short_cycle_count = rt
                .short_cycle_count
                .min(self.config.long_break_every_n_short.saturating_sub(1));
            self.postpone_used = false;
            self.consecutive_skips = carried_skips;
        } else {
            let preview_floor = self.config.preview_duration_sec.saturating_add(1);
            self.next_break_sec = rt
                .next_break_sec
                .saturating_sub(elapsed_sec)
                .clamp(preview_floor, full_break);
            self.next_blink_sec = rt
                .next_blink_sec
                .saturating_sub(elapsed_sec)
                .clamp(1, full_blink);
            self.short_cycle_count = rt
                .short_cycle_count
                .min(self.config.long_break_every_n_short.saturating_sub(1));
            self.postpone_used = rt.postpone_used;
            self.consecutive_skips = carried_skips;
        }
    }

    /// Pure deterministic upcoming break timeline for iOS schedule-ahead notifications.
    #[allow(dead_code)]
    pub fn compute_upcoming_reminders(
        &self,
        now_epoch_ms: u64,
        count: usize,
    ) -> Vec<ScheduledReminder> {
        if count == 0
            || matches!(
                self.state,
                MachineState::Paused | MachineState::Suppressed(_)
            )
        {
            return Vec::new();
        }

        let mut reminders = Vec::with_capacity(count);
        let cycle_len = self.config.long_break_every_n_short.max(1);
        let short_interval_ms = (self.config.short_break_interval_min as u64) * 60_000;
        let short_dur_ms = (self.config.short_break_duration_sec as u64) * 1000;
        let long_dur_ms = (self.config.long_break_duration_sec as u64) * 1000;

        let mut cycle_idx = self.short_cycle_count;
        let mut cursor_ms = now_epoch_ms + (self.next_break_sec as u64) * 1000;

        for i in 0..count {
            if i > 0 {
                cursor_ms += short_interval_ms;
            }
            let is_long = cycle_idx + 1 >= cycle_len;
            let (kind, duration_sec, duration_ms) = if is_long {
                cycle_idx = 0;
                (
                    BreakKind::Long,
                    self.config.long_break_duration_sec,
                    long_dur_ms,
                )
            } else {
                cycle_idx += 1;
                (
                    BreakKind::Short,
                    self.config.short_break_duration_sec,
                    short_dur_ms,
                )
            };

            reminders.push(ScheduledReminder {
                trigger_at_epoch_ms: cursor_ms,
                kind,
                duration_sec,
            });
            cursor_ms += duration_ms;
        }

        reminders
    }

    fn return_state_after_cue(&mut self, was_trial: bool) -> MachineState {
        if was_trial && self.paused_before_trial {
            self.paused_before_trial = false;
            MachineState::Paused
        } else {
            self.paused_before_trial = false;
            MachineState::Active
        }
    }

    fn rollover_date_if_needed(&mut self, today: &str) -> bool {
        if self.stats.date != today {
            self.stats = TodayStats {
                date: today.to_string(),
                ..TodayStats::default()
            };
            self.focus_counted_while_idle_sec = 0;
            self.consecutive_skips = 0;
            self.stats_dirty = true;
            true
        } else {
            false
        }
    }

    /// ActivityWatch-style backdating: reclaim `active_focus_sec` counted while the user was
    /// already away prior to crossing the idle freeze threshold.
    fn backdate_idle_focus(&mut self) {
        if self.focus_counted_while_idle_sec > 0 {
            self.stats.active_focus_sec = self
                .stats
                .active_focus_sec
                .saturating_sub(self.focus_counted_while_idle_sec);
            self.focus_counted_while_idle_sec = 0;
            self.stats_dirty = true;
        }
    }

    fn start_resting_state(&mut self, kind: BreakKind, trial: bool) -> MachineState {
        let dur = match kind {
            BreakKind::Short => self.config.short_break_duration_sec,
            BreakKind::Long => self.config.long_break_duration_sec,
        };
        self.focus_counted_while_idle_sec = 0;
        if !trial {
            self.postpone_used = false;
        }
        self.phase_generation += 1;
        MachineState::Resting {
            kind,
            remaining_sec: dur,
            total_sec: dur,
            elapsed_sec: 0,
            guard_active: false,
            trial,
        }
    }

    /// Single authoritative reducer: applies `event`, updates internal state, and computes
    /// minimal exact `TransitionEffects` for the global effect dispatcher.
    pub fn reduce(&mut self, event: StateEvent) -> TransitionEffects {
        let prev_status = self.state.global_status();
        let prev_win_tag = self.state.window_mode_tag();
        let prev_resting = self.state.is_resting();
        let prev_postponed = self.postponed_info().is_some();

        let mut fx = TransitionEffects::default();
        let mut reason: &'static str = "";

        match event {
            StateEvent::Tick {
                today,
                idle_sec,
                fullscreen_now,
                screen_locked,
                system_dnd,
            } => {
                if self.rollover_date_if_needed(&today) {
                    fx.persist_stats = true;
                }

                if idle_sec == 0 || idle_sec < self.last_idle_sec {
                    self.focus_counted_while_idle_sec = 0;
                }
                self.last_idle_sec = idle_sec;
                if screen_locked {
                    self.lock_away_sec = self.lock_away_sec.saturating_add(1);
                } else {
                    self.lock_away_sec = 0;
                }

                self.ticks_since_stats_save += 1;
                if self.ticks_since_stats_save >= 60 {
                    self.ticks_since_stats_save = 0;
                    if self.stats_dirty {
                        fx.persist_stats = true;
                    }
                    fx.persist_runtime = true;
                }

                // Manual pause freezes everything unconditionally
                if matches!(self.state, MachineState::Paused) {
                    return fx;
                }

                let in_rest_or_dismiss = matches!(
                    self.state,
                    MachineState::Resting { .. } | MachineState::Dismissing { .. }
                );
                let in_trial = self.state.is_trial();

                // 1. Hard Away (Lock-screen / Screensaver): freeze immediately, reset at 1m / 5m.
                if !in_rest_or_dismiss
                    && !in_trial
                    && self.config.idle_auto_reset
                    && screen_locked
                {
                    self.backdate_idle_focus();
                    let away_sec = self.lock_away_sec.max(idle_sec);
                    if away_sec >= LOCK_SHORT_RESET_SEC {
                        self.fullscreen_deferred_break = false;
                        self.reset_break_countdown();
                        self.next_blink_sec = self.config.blink_interval_sec;
                    }
                    if away_sec >= LOCK_LONG_RESET_SEC {
                        self.short_cycle_count = 0;
                        self.consecutive_skips = 0;
                    }
                    if !matches!(self.state, MachineState::Suppressed(SuppressKind::Idle)) {
                        self.phase_generation += 1;
                        self.state = MachineState::Suppressed(SuppressKind::Idle);
                        reason = "screen_locked";
                    }
                }
                // 2a. Mobile System DND sync: follows OS Do Not Disturb without 15m idle fallback.
                else if !in_rest_or_dismiss
                    && !in_trial
                    && self.config.system_dnd_sync
                    && system_dnd
                {
                    if matches!(self.state, MachineState::Preview { .. }) {
                        self.fullscreen_deferred_break = true;
                    }
                    if !matches!(
                        self.state,
                        MachineState::Suppressed(SuppressKind::SystemDnd)
                    ) {
                        self.phase_generation += 1;
                        self.state = MachineState::Suppressed(SuppressKind::SystemDnd);
                        reason = "system_dnd_detected";
                    }
                }
                // 2b. Desktop Fullscreen DND: higher priority than soft desktop idle so movies/meetings
                // are not accidentally reset at 3-5m; 15m untouched acts as away fallback.
                else if !in_rest_or_dismiss
                    && !in_trial
                    && self.config.fullscreen_dnd
                    && fullscreen_now
                {
                    if self.config.idle_auto_reset && idle_sec >= FULLSCREEN_IDLE_FALLBACK_SEC {
                        self.backdate_idle_focus();
                        self.fullscreen_deferred_break = false;
                        self.reset_break_countdown();
                        self.next_blink_sec = self.config.blink_interval_sec;
                        self.short_cycle_count = 0;
                        self.consecutive_skips = 0;
                        if !matches!(self.state, MachineState::Suppressed(SuppressKind::Idle)) {
                            self.phase_generation += 1;
                            self.state = MachineState::Suppressed(SuppressKind::Idle);
                            reason = "fullscreen_idle_fallback";
                        }
                    } else {
                        if matches!(self.state, MachineState::Preview { .. }) {
                            self.fullscreen_deferred_break = true;
                        }
                        if !matches!(
                            self.state,
                            MachineState::Suppressed(SuppressKind::Fullscreen)
                        ) {
                            self.phase_generation += 1;
                            self.state = MachineState::Suppressed(SuppressKind::Fullscreen);
                            reason = "fullscreen_detected";
                        }
                    }
                }
                // 3. Soft Desktop Idle: freeze + backdate focus at 3m; reset timers only at 5m.
                else if !in_rest_or_dismiss
                    && !in_trial
                    && self.config.idle_auto_reset
                    && idle_sec >= IDLE_FREEZE_SEC
                {
                    self.backdate_idle_focus();
                    if !matches!(self.state, MachineState::Suppressed(SuppressKind::Idle)) {
                        self.phase_generation += 1;
                        self.state = MachineState::Suppressed(SuppressKind::Idle);
                        reason = "idle_detected";
                    }
                    if idle_sec >= IDLE_NATURAL_RESET_SEC {
                        self.fullscreen_deferred_break = false;
                        self.reset_break_countdown();
                        self.next_blink_sec = self.config.blink_interval_sec;
                        self.short_cycle_count = 0;
                        self.consecutive_skips = 0;
                    }
                }
                // 4. Normal state progression
                else {
                    // Leaving Suppressed -> return cleanly to Active
                    if let MachineState::Suppressed(kind) = self.state {
                        if matches!(kind, SuppressKind::Fullscreen | SuppressKind::SystemDnd)
                            || self.fullscreen_deferred_break
                        {
                            let min_after_exit =
                                self.config.preview_duration_sec + FULLSCREEN_EXIT_BUFFER_SEC;
                            if self.fullscreen_deferred_break
                                || self.next_break_sec < min_after_exit
                            {
                                self.next_break_sec = min_after_exit;
                            }
                            self.fullscreen_deferred_break = false;
                        }
                        reason = match kind {
                            SuppressKind::Fullscreen => "fullscreen_exited",
                            SuppressKind::SystemDnd => "system_dnd_exited",
                            SuppressKind::Idle => "idle_resumed",
                        };
                        self.state = MachineState::Active;
                    }

                    match self.state.clone() {
                        MachineState::Active => {
                            self.stats.active_focus_sec += 1;
                            if idle_sec > 0 {
                                self.focus_counted_while_idle_sec =
                                    self.focus_counted_while_idle_sec.saturating_add(1);
                            }
                            self.stats_dirty = true;

                            if self.next_break_sec > 0 {
                                self.next_break_sec -= 1;
                            }

                            let preview_sec = self.config.preview_duration_sec;
                            if self.next_break_sec <= preview_sec {
                                let kind = self.next_break_kind();
                                if preview_sec > 0 {
                                    self.phase_generation += 1;
                                    self.state = MachineState::Preview {
                                        kind,
                                        remaining_sec: preview_sec,
                                        total_sec: preview_sec,
                                        trial: false,
                                    };
                                    reason = "break_preview_started";
                                } else {
                                    self.state = self.start_resting_state(kind, false);
                                    fx.notify_break = Some(kind);
                                    reason = "break_started";
                                }
                                fx.ensure_monitors = true;
                            } else if self.config.blink_enabled {
                                if self.next_blink_sec > 1 {
                                    self.next_blink_sec -= 1;
                                } else {
                                    self.next_blink_sec = self.config.blink_interval_sec;
                                    self.blink_seq += 1;
                                    self.stats.blink_count += 1;
                                    self.stats_dirty = true;
                                    self.phase_generation += 1;
                                    self.state = MachineState::Blink {
                                        seq: self.blink_seq,
                                        trial: false,
                                    };
                                    fx.ensure_monitors = true;
                                    fx.schedule_blink_finish = Some(self.phase_generation);
                                    reason = "blink_cue";
                                }
                            }
                        }
                        MachineState::Blink { trial, .. } => {
                            if !trial {
                                self.stats.active_focus_sec += 1;
                                if idle_sec > 0 {
                                    self.focus_counted_while_idle_sec =
                                        self.focus_counted_while_idle_sec.saturating_add(1);
                                }
                                self.stats_dirty = true;
                                if self.next_break_sec > 1 {
                                    self.next_break_sec -= 1;
                                }
                            }
                        }
                        MachineState::Preview {
                            kind,
                            remaining_sec,
                            total_sec,
                            trial,
                        } => {
                            if remaining_sec <= 1 {
                                self.state = self.start_resting_state(kind, trial);
                                fx.ensure_monitors = true;
                                if !trial {
                                    fx.notify_break = Some(kind);
                                }
                                reason = "preview_to_resting";
                            } else {
                                self.state = MachineState::Preview {
                                    kind,
                                    remaining_sec: remaining_sec - 1,
                                    total_sec,
                                    trial,
                                };
                            }
                        }
                        MachineState::Resting {
                            kind,
                            remaining_sec,
                            total_sec,
                            elapsed_sec,
                            trial,
                            ..
                        } => {
                            if remaining_sec <= 1 {
                                if !trial {
                                    match kind {
                                        BreakKind::Short => {
                                            self.stats.short_completed += 1;
                                            self.short_cycle_count += 1;
                                        }
                                        BreakKind::Long => {
                                            self.stats.long_completed += 1;
                                            self.short_cycle_count = 0;
                                        }
                                    }
                                    self.stats_dirty = true;
                                    self.consecutive_skips = 0;
                                    self.reset_break_countdown();
                                    self.next_blink_sec = self.config.blink_interval_sec;
                                    fx.persist_stats = true;
                                    fx.persist_runtime = true;
                                }
                                if self.config.sound_enabled {
                                    self.chime_seq += 1;
                                }
                                self.phase_generation += 1;
                                self.state = MachineState::Dismissing {
                                    kind,
                                    completed: true,
                                    trial,
                                };
                                fx.schedule_dismiss_finish = Some(self.phase_generation);
                                reason = "rest_completed";
                            } else {
                                self.state = MachineState::Resting {
                                    kind,
                                    remaining_sec: remaining_sec - 1,
                                    total_sec,
                                    elapsed_sec: elapsed_sec + 1,
                                    guard_active: false,
                                    trial,
                                };
                            }
                        }
                        MachineState::Dismissing { .. }
                        | MachineState::Paused
                        | MachineState::Suppressed(_) => {}
                    }
                }
            }

            StateEvent::SystemWake { today, slept_sec } => {
                if self.rollover_date_if_needed(&today) {
                    fx.persist_stats = true;
                }
                if slept_sec >= WAKE_SHORT_RESET_SEC {
                    self.focus_counted_while_idle_sec = 0;
                    self.reset_break_countdown();
                    self.next_blink_sec = self.config.blink_interval_sec;
                    self.fullscreen_deferred_break = false;
                    if slept_sec >= WAKE_LONG_RESET_SEC {
                        self.short_cycle_count = 0;
                        self.consecutive_skips = 0;
                    }
                    fx.persist_runtime = true;
                    // Preserve explicit manual pause; otherwise return cleanly to Active
                    if !matches!(self.state, MachineState::Paused) {
                        self.paused_before_trial = false;
                        self.phase_generation += 1;
                        self.state = MachineState::Active;
                        reason = "system_wake_reset";
                    }
                }
            }

            StateEvent::ReconcileElapsed {
                today,
                wall_elapsed_sec,
                screen_off_sec,
            } => {
                if self.rollover_date_if_needed(&today) {
                    fx.persist_stats = true;
                }

                if self.config.idle_auto_reset && screen_off_sec >= LOCK_SHORT_RESET_SEC {
                    self.focus_counted_while_idle_sec = 0;
                    self.fullscreen_deferred_break = false;
                    self.reset_break_countdown();
                    self.next_blink_sec = self.config.blink_interval_sec;
                    if screen_off_sec >= LOCK_LONG_RESET_SEC {
                        self.short_cycle_count = 0;
                        self.consecutive_skips = 0;
                    }
                    fx.persist_runtime = true;
                    if !matches!(self.state, MachineState::Paused) {
                        self.paused_before_trial = false;
                        self.phase_generation += 1;
                        self.state = MachineState::Active;
                        reason = "screen_off_reconcile_reset";
                    }
                } else if matches!(self.state, MachineState::Active) && wall_elapsed_sec > 0 {
                    let active_wall = wall_elapsed_sec.saturating_sub(screen_off_sec);
                    if active_wall > 0 {
                        self.stats.active_focus_sec =
                            self.stats.active_focus_sec.saturating_add(active_wall);
                        self.stats_dirty = true;

                        let preview_sec = self.config.preview_duration_sec;
                        if self.next_break_sec <= active_wall {
                            let kind = self.next_break_kind();
                            self.state = self.start_resting_state(kind, false);
                            fx.ensure_monitors = true;
                            fx.notify_break = Some(kind);
                            reason = "reconcile_break_started";
                        } else {
                            self.next_break_sec -= active_wall;
                            if self.next_break_sec <= preview_sec && preview_sec > 0 {
                                let kind = self.next_break_kind();
                                self.phase_generation += 1;
                                self.state = MachineState::Preview {
                                    kind,
                                    remaining_sec: self.next_break_sec.max(1),
                                    total_sec: preview_sec,
                                    trial: false,
                                };
                                fx.ensure_monitors = true;
                                reason = "reconcile_preview_started";
                            } else if self.config.blink_enabled {
                                let blink_interval = self.config.blink_interval_sec.max(1);
                                let rem = self.next_blink_sec;
                                if active_wall >= rem {
                                    let leftover = (active_wall - rem) % blink_interval;
                                    self.next_blink_sec = blink_interval - leftover;
                                } else {
                                    self.next_blink_sec -= active_wall;
                                }
                            }
                        }
                        fx.persist_runtime = true;
                    }
                }
            }

            StateEvent::TogglePause => {
                if matches!(self.state, MachineState::Paused) {
                    self.state = MachineState::Active;
                    reason = "manual_resume";
                } else {
                    self.paused_before_trial = false;
                    self.phase_generation += 1;
                    self.state = MachineState::Paused;
                    reason = "manual_pause";
                }
                fx.persist_runtime = true;
            }

            StateEvent::Resume => {
                if matches!(self.state, MachineState::Paused) {
                    self.state = MachineState::Active;
                    fx.persist_runtime = true;
                    reason = "manual_resume";
                }
            }

            StateEvent::ResetTimer => {
                self.paused_before_trial = false;
                self.fullscreen_deferred_break = false;
                self.focus_counted_while_idle_sec = 0;
                self.reset_break_countdown();
                self.next_blink_sec = self.config.blink_interval_sec;
                self.phase_generation += 1;
                self.state = MachineState::Active;
                fx.persist_runtime = true;
                reason = "manual_reset";
            }

            StateEvent::TriggerBlink { trial } => {
                if !matches!(self.state, MachineState::Resting { .. }) {
                    if trial {
                        if matches!(self.state, MachineState::Paused) {
                            self.paused_before_trial = true;
                        }
                    } else {
                        self.stats.blink_count += 1;
                        self.stats_dirty = true;
                    }
                    self.blink_seq += 1;
                    self.phase_generation += 1;
                    self.state = MachineState::Blink {
                        seq: self.blink_seq,
                        trial,
                    };
                    fx.ensure_monitors = true;
                    fx.sync_windows = true;
                    fx.schedule_blink_finish = Some(self.phase_generation);
                    reason = if trial { "trial_blink" } else { "manual_blink" };
                }
            }

            StateEvent::TriggerPreview { kind, trial } => {
                if trial {
                    if matches!(self.state, MachineState::Paused) {
                        self.paused_before_trial = true;
                    }
                } else {
                    self.paused_before_trial = false;
                }
                let preview_sec = self.config.preview_duration_sec;
                self.phase_generation += 1;
                self.state = MachineState::Preview {
                    kind,
                    remaining_sec: preview_sec,
                    total_sec: preview_sec,
                    trial,
                };
                fx.ensure_monitors = true;
                fx.sync_windows = true;
                reason = if trial {
                    "trial_preview"
                } else {
                    "manual_preview"
                };
            }

            StateEvent::TriggerRest { kind, trial } => {
                // If transitioning directly from a trial preview via "Rest now", keep trial status
                let effective_trial = trial
                    || matches!(
                        self.state,
                        MachineState::Preview { trial: true, .. }
                    );
                if effective_trial {
                    if matches!(self.state, MachineState::Paused) {
                        self.paused_before_trial = true;
                    }
                } else {
                    self.paused_before_trial = false;
                }
                self.state = self.start_resting_state(kind, effective_trial);
                fx.ensure_monitors = true;
                fx.sync_windows = true;
                reason = if effective_trial {
                    "trial_rest"
                } else {
                    "manual_rest"
                };
            }

            StateEvent::SkipRest { force: _ } => match self.state.clone() {
                MachineState::Resting { kind, trial, .. } => {
                    if !trial {
                        match kind {
                            BreakKind::Short => {
                                self.stats.short_skipped += 1;
                                self.short_cycle_count += 1;
                            }
                            BreakKind::Long => {
                                self.stats.long_skipped += 1;
                                self.short_cycle_count = 0;
                            }
                        }
                        self.stats_dirty = true;
                        self.consecutive_skips = self.consecutive_skips.saturating_add(1);
                        self.reset_break_countdown();
                        self.next_blink_sec = self.config.blink_interval_sec;
                        fx.persist_stats = true;
                        fx.persist_runtime = true;
                    }
                    self.phase_generation += 1;
                    self.state = MachineState::Dismissing {
                        kind,
                        completed: false,
                        trial,
                    };
                    fx.schedule_dismiss_finish = Some(self.phase_generation);
                    reason = if trial { "trial_dismissed" } else { "rest_skipped" };
                }
                MachineState::Preview { kind, trial, .. } => {
                    if !trial {
                        match kind {
                            BreakKind::Short => {
                                self.stats.short_skipped += 1;
                                self.short_cycle_count += 1;
                            }
                            BreakKind::Long => {
                                self.stats.long_skipped += 1;
                                self.short_cycle_count = 0;
                            }
                        }
                        self.stats_dirty = true;
                        self.consecutive_skips = self.consecutive_skips.saturating_add(1);
                        self.reset_break_countdown();
                        fx.persist_stats = true;
                        fx.persist_runtime = true;
                    }
                    self.phase_generation += 1;
                    self.state = self.return_state_after_cue(trial);
                    reason = "preview_skipped";
                }
                _ => {}
            },

            StateEvent::PostponeBreak => match self.state {
                MachineState::Preview { trial: true, .. } => {
                    // Trial preview: "postpone" simply closes the demo without touching rhythm/stats.
                    self.phase_generation += 1;
                    self.state = self.return_state_after_cue(true);
                    reason = "trial_postponed";
                }
                MachineState::Preview {
                    kind, trial: false, ..
                } if !self.postpone_used => {
                    self.postpone_used = true;
                    self.next_break_sec = Self::postpone_sec_for(kind);
                    match kind {
                        BreakKind::Short => self.stats.short_postponed += 1,
                        BreakKind::Long => self.stats.long_postponed += 1,
                    }
                    self.stats_dirty = true;
                    fx.persist_stats = true;
                    fx.persist_runtime = true;
                    self.phase_generation += 1;
                    self.state = MachineState::Active;
                    reason = "break_postponed";
                }
                // Already postponed once, or not in a preview (stale notification action): ignore.
                _ => {}
            },

            StateEvent::ExtendRest { extra_sec } => {
                if let MachineState::Resting {
                    kind,
                    remaining_sec,
                    total_sec,
                    elapsed_sec,
                    trial,
                    ..
                } = self.state
                {
                    self.state = MachineState::Resting {
                        kind,
                        remaining_sec: remaining_sec + extra_sec,
                        total_sec: total_sec + extra_sec,
                        elapsed_sec,
                        guard_active: false,
                        trial,
                    };
                }
            }

            StateEvent::FinishBlink { gen } => {
                if self.phase_generation == gen {
                    if let MachineState::Blink { trial, .. } = self.state {
                        self.state = self.return_state_after_cue(trial);
                        reason = "blink_finished";
                    }
                }
            }

            StateEvent::FinishDismiss { gen } => {
                if self.phase_generation == gen {
                    if let MachineState::Dismissing { trial, .. } = self.state {
                        self.state = self.return_state_after_cue(trial);
                        reason = "dismiss_finished";
                    }
                }
            }

            StateEvent::UpdateConfig(mut new_config) => {
                new_config.enforce_scientific_rhythm();
                // Keep the system-validated pause shortcut managed via UpdatePauseShortcut
                new_config.pause_shortcut = self.config.pause_shortcut.clone();
                let capsule_changed = new_config.show_capsule != self.config.show_capsule;
                let dnd_disabled = !new_config.fullscreen_dnd
                    && matches!(
                        self.state,
                        MachineState::Suppressed(SuppressKind::Fullscreen)
                    );
                let sys_dnd_disabled = !new_config.system_dnd_sync
                    && matches!(
                        self.state,
                        MachineState::Suppressed(SuppressKind::SystemDnd)
                    );
                let idle_disabled = !new_config.idle_auto_reset
                    && matches!(self.state, MachineState::Suppressed(SuppressKind::Idle));

                self.config = new_config;
                fx.persist_config = true;

                if capsule_changed
                    && (matches!(self.state, MachineState::Preview { .. })
                        || self.postponed_info().is_some())
                {
                    fx.sync_windows = true;
                }
                if dnd_disabled || sys_dnd_disabled || idle_disabled {
                    self.state = MachineState::Active;
                    reason = "config_resumed";
                }
            }

            StateEvent::UpdatePauseShortcut(canonical) => {
                self.config.pause_shortcut = canonical;
                fx.persist_config = true;
            }

            StateEvent::UpdateMonitorCount(count) => {
                if count > 0 {
                    self.monitor_count = count;
                }
            }

            StateEvent::CompleteOnboarding => {
                self.config.onboarding_completed = true;
                if cfg!(target_os = "android") {
                    self.config.mobile_overlay_enabled = true;
                }
                self.paused_before_trial = false;
                self.fullscreen_deferred_break = false;
                self.focus_counted_while_idle_sec = 0;
                self.reset_break_countdown();
                self.next_blink_sec = self.config.blink_interval_sec;
                self.short_cycle_count = 0;
                self.consecutive_skips = 0;
                self.phase_generation += 1;
                self.state = MachineState::Active;
                fx.persist_config = true;
                fx.persist_runtime = true;
                reason = "onboarding_completed";
            }

            StateEvent::FastForward {
                break_sec,
                blink_sec,
            } => {
                if let Some(sec) = break_sec {
                    self.next_break_sec = sec.max(1);
                    self.postpone_used = false;
                }
                if let Some(sec) = blink_sec {
                    self.next_blink_sec = sec.max(1);
                }
                self.paused_before_trial = false;
                self.fullscreen_deferred_break = false;
                if !matches!(self.state, MachineState::Active) {
                    self.phase_generation += 1;
                    self.state = MachineState::Active;
                    reason = "debug_fast_forward";
                }
            }
        }

        // Compute automatic transition side-effects from before/after diff
        let next_status = self.state.global_status();
        let next_win_tag = self.state.window_mode_tag();
        let next_resting = self.state.is_resting();
        let next_postponed = self.postponed_info().is_some();

        if prev_win_tag != next_win_tag || prev_postponed != next_postponed {
            fx.sync_windows = true;
        }
        if prev_resting != next_resting {
            fx.escape_hotkey = Some(next_resting);
        }
        if prev_status != next_status {
            fx.persist_runtime = true;
            fx.transition = Some(StateTransition {
                from: prev_status,
                to: next_status,
                reason: if reason.is_empty() {
                    "state_changed".to_string()
                } else {
                    reason.to_string()
                },
            });
        }

        if fx.persist_stats {
            self.stats_dirty = false;
        }

        fx
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn test_fsm() -> FsmCore {
        let mut stats = TodayStats::default();
        stats.date = "2026-12-11".to_string();
        FsmCore::new(AppConfig::default(), stats, 1)
    }

    fn tick(idle_sec: u32, fullscreen_now: bool, screen_locked: bool) -> StateEvent {
        StateEvent::Tick {
            today: "2026-12-11".into(),
            idle_sec,
            fullscreen_now,
            screen_locked,
            system_dnd: false,
        }
    }

    #[test]
    fn active_tick_decrements_break_blink_and_focus() {
        let mut fsm = test_fsm();
        let initial_break = fsm.next_break_sec;
        let initial_blink = fsm.next_blink_sec;

        fsm.reduce(tick(0, false, false));

        assert_eq!(fsm.state, MachineState::Active);
        assert_eq!(fsm.next_break_sec, initial_break - 1);
        assert_eq!(fsm.next_blink_sec, initial_blink - 1);
        assert_eq!(fsm.stats.active_focus_sec, 1);
    }

    #[test]
    fn fullscreen_freezes_both_break_and_blink_then_resumes_with_grace() {
        let mut fsm = test_fsm();
        fsm.next_break_sec = 40;
        fsm.next_blink_sec = 50;

        let fx_enter = fsm.reduce(tick(0, true, false));

        assert_eq!(fsm.snapshot().status, GlobalStatus::FullscreenDnd);
        assert_eq!(fsm.next_break_sec, 40);
        assert_eq!(fsm.next_blink_sec, 50);
        assert_eq!(fsm.stats.active_focus_sec, 0);
        assert!(fx_enter.transition.is_some());

        // Exiting fullscreen with < 45s remaining gives 30s grace buffer + 15s preview
        fsm.next_break_sec = 20;
        let fx_exit = fsm.reduce(tick(0, false, false));

        assert_eq!(fsm.snapshot().status, GlobalStatus::Active);
        assert!(fx_exit.transition.is_some());
        assert_eq!(
            fsm.next_break_sec,
            fsm.config.preview_duration_sec + FULLSCREEN_EXIT_BUFFER_SEC - 1
        );
    }

    #[test]
    fn system_dnd_suppresses_and_exits_cleanly() {
        let mut fsm = test_fsm();
        fsm.next_break_sec = 200;

        let fx_enter = fsm.reduce(StateEvent::Tick {
            today: "2026-12-11".into(),
            idle_sec: 0,
            fullscreen_now: false,
            screen_locked: false,
            system_dnd: true,
        });
        assert_eq!(fsm.snapshot().status, GlobalStatus::SystemDnd);
        assert_eq!(fsm.next_break_sec, 200);
        assert_eq!(
            fx_enter.transition.as_ref().map(|t| t.reason.as_str()),
            Some("system_dnd_detected")
        );

        let fx_exit = fsm.reduce(tick(0, false, false));
        assert_eq!(fsm.snapshot().status, GlobalStatus::Active);
        assert_eq!(
            fx_exit.transition.as_ref().map(|t| t.reason.as_str()),
            Some("system_dnd_exited")
        );
    }

    #[test]
    fn soft_idle_freezes_and_backdates_at_3m_then_resets_at_5m() {
        let mut fsm = test_fsm();
        fsm.next_break_sec = 600;
        fsm.next_blink_sec = 220;
        fsm.short_cycle_count = 2;

        // 10s of active input -> 10s real focus time
        for _ in 0..10 {
            fsm.reduce(tick(0, false, false));
        }
        assert_eq!(fsm.stats.active_focus_sec, 10);

        // Next 179s with no input -> still Active, but idle focus is tracked
        for s in 1..IDLE_FREEZE_SEC {
            fsm.reduce(tick(s, false, false));
        }
        assert_eq!(fsm.snapshot().status, GlobalStatus::Active);
        assert_eq!(fsm.stats.active_focus_sec, 10 + IDLE_FREEZE_SEC - 1);

        // At 180s (3m): freeze into IdlePaused WITHOUT resetting timers, and backdate focus time!
        let saved_break = fsm.next_break_sec;
        let saved_blink = fsm.next_blink_sec;
        fsm.reduce(tick(IDLE_FREEZE_SEC, false, false));
        assert_eq!(fsm.snapshot().status, GlobalStatus::IdlePaused);
        assert_eq!(fsm.next_break_sec, saved_break);
        assert_eq!(fsm.next_blink_sec, saved_blink);
        assert_eq!(fsm.short_cycle_count, 2);
        assert_eq!(fsm.stats.active_focus_sec, 10);

        // Returning before 5m (e.g. 4m reading without mouse) resumes existing countdown
        fsm.reduce(tick(0, false, false));
        assert_eq!(fsm.snapshot().status, GlobalStatus::Active);
        assert_eq!(fsm.next_break_sec, saved_break - 1);

        // Reaching 5m idle triggers Natural Break reset for both short break & long cycle
        fsm.reduce(tick(IDLE_NATURAL_RESET_SEC, false, false));
        assert_eq!(fsm.snapshot().status, GlobalStatus::IdlePaused);
        assert_eq!(fsm.next_break_sec, fsm.config.short_break_interval_min * 60);
        assert_eq!(fsm.next_blink_sec, fsm.config.blink_interval_sec);
        assert_eq!(fsm.short_cycle_count, 0);
    }

    #[test]
    fn screen_lock_freezes_immediately_resets_short_at_1m_and_long_at_5m() {
        let mut fsm = test_fsm();
        fsm.next_break_sec = 400;
        fsm.next_blink_sec = 80;
        fsm.short_cycle_count = 2;

        // t=1s screen locked (even with idle_sec == 0): freezes immediately
        let fx_lock = fsm.reduce(tick(0, false, true));
        assert_eq!(fsm.snapshot().status, GlobalStatus::IdlePaused);
        assert_eq!(
            fx_lock.transition.as_ref().map(|t| t.reason.as_str()),
            Some("screen_locked")
        );
        assert_eq!(fsm.next_break_sec, 400);

        // Brief lock < 60s preserves timers when unlocked
        for _ in 2..=30 {
            fsm.reduce(tick(0, false, true));
        }
        assert_eq!(fsm.next_break_sec, 400);

        // Reaching 60s locked resets 20m break & 3m blink, keeps cycle
        for _ in 31..=LOCK_SHORT_RESET_SEC {
            fsm.reduce(tick(0, false, true));
        }
        assert_eq!(fsm.next_break_sec, fsm.config.short_break_interval_min * 60);
        assert_eq!(fsm.next_blink_sec, fsm.config.blink_interval_sec);
        assert_eq!(fsm.short_cycle_count, 2);

        // Reaching 300s locked also resets long cycle count
        for _ in (LOCK_SHORT_RESET_SEC + 1)..=LOCK_LONG_RESET_SEC {
            fsm.reduce(tick(0, false, true));
        }
        assert_eq!(fsm.short_cycle_count, 0);
    }

    #[test]
    fn fullscreen_stays_dnd_past_5m_idle_until_15m_fallback_or_lock() {
        let mut fsm = test_fsm();
        fsm.next_break_sec = 500;
        fsm.next_blink_sec = 60;
        fsm.short_cycle_count = 1;

        // Fullscreen + 300s idle (movie/meeting): stays FullscreenDnd, timers preserved
        fsm.reduce(tick(IDLE_NATURAL_RESET_SEC, true, false));
        assert_eq!(fsm.snapshot().status, GlobalStatus::FullscreenDnd);
        assert_eq!(fsm.next_break_sec, 500);
        assert_eq!(fsm.next_blink_sec, 60);
        assert_eq!(fsm.short_cycle_count, 1);

        // Locking screen while fullscreen switches immediately to IdlePaused
        let fx_lock = fsm.reduce(tick(301, true, true));
        assert_eq!(fsm.snapshot().status, GlobalStatus::IdlePaused);
        assert_eq!(
            fx_lock.transition.as_ref().map(|t| t.reason.as_str()),
            Some("screen_locked")
        );

        // Back to unlocked fullscreen, then hit 15m untouched fallback -> resets cycle
        fsm.reduce(tick(0, true, false));
        assert_eq!(fsm.snapshot().status, GlobalStatus::FullscreenDnd);

        let fx_fallback = fsm.reduce(tick(FULLSCREEN_IDLE_FALLBACK_SEC, true, false));
        assert_eq!(fsm.snapshot().status, GlobalStatus::IdlePaused);
        assert_eq!(
            fx_fallback.transition.as_ref().map(|t| t.reason.as_str()),
            Some("fullscreen_idle_fallback")
        );
        assert_eq!(fsm.next_break_sec, fsm.config.short_break_interval_min * 60);
        assert_eq!(fsm.next_blink_sec, fsm.config.blink_interval_sec);
        assert_eq!(fsm.short_cycle_count, 0);
        assert_eq!(fsm.stats.active_focus_sec, 0);
    }

    #[test]
    fn skip_rest_succeeds_without_strict_mode_or_guard() {
        let mut fsm = test_fsm();
        fsm.next_break_sec = 500;
        fsm.short_cycle_count = 1;

        let fx_start = fsm.reduce(StateEvent::TriggerRest {
            kind: BreakKind::Short,
            trial: false,
        });
        assert_eq!(fx_start.escape_hotkey, Some(true));
        if let Phase::Resting { guard_active, .. } = fsm.snapshot().phase {
            assert!(!guard_active);
        } else {
            panic!("expected resting phase");
        }

        // Once frontend/native 1.5s hold completes, SkipRest always succeeds immediately
        let fx_skip = fsm.reduce(StateEvent::SkipRest { force: false });
        assert_eq!(fx_skip.escape_hotkey, Some(false));
        assert!(fx_skip.persist_stats);
        let dismiss_gen = fx_skip.schedule_dismiss_finish.expect("dismiss timer");
        fsm.reduce(StateEvent::FinishDismiss { gen: dismiss_gen });

        assert_eq!(fsm.state, MachineState::Active);
        assert_eq!(fsm.stats.short_skipped, 1);
        assert_eq!(fsm.short_cycle_count, 2);
        assert_eq!(fsm.next_break_sec, fsm.config.short_break_interval_min * 60);
    }

    #[test]
    fn trial_rest_does_not_pollute_stats_or_cycle() {
        let mut fsm = test_fsm();
        fsm.next_break_sec = 900;
        fsm.short_cycle_count = 1;

        let fx_start = fsm.reduce(StateEvent::TriggerRest {
            kind: BreakKind::Short,
            trial: true,
        });
        assert_eq!(fx_start.escape_hotkey, Some(true));
        assert!(fsm.snapshot().is_trial);

        let fx_skip = fsm.reduce(StateEvent::SkipRest { force: false });
        assert_eq!(fx_skip.escape_hotkey, Some(false));
        assert!(!fx_skip.persist_stats);
        let dismiss_gen = fx_skip.schedule_dismiss_finish.expect("dismiss timer");

        fsm.reduce(StateEvent::FinishDismiss { gen: dismiss_gen });

        assert_eq!(fsm.state, MachineState::Active);
        assert_eq!(fsm.short_cycle_count, 1);
        assert_eq!(fsm.next_break_sec, 900);
        assert_eq!(fsm.stats.short_skipped, 0);
        assert_eq!(fsm.stats.short_completed, 0);
    }

    #[test]
    fn trial_from_paused_returns_to_paused() {
        let mut fsm = test_fsm();
        fsm.reduce(StateEvent::TogglePause);
        assert_eq!(fsm.state, MachineState::Paused);

        let fx = fsm.reduce(StateEvent::TriggerBlink { trial: true });
        let blink_gen = fx.schedule_blink_finish.expect("blink timer");
        fsm.reduce(StateEvent::FinishBlink { gen: blink_gen });

        assert_eq!(fsm.state, MachineState::Paused);
        assert_eq!(fsm.stats.blink_count, 0);
    }

    #[test]
    fn real_cycle_advances_to_long_break_and_wraps() {
        let mut fsm = test_fsm();
        assert_eq!(fsm.next_break_kind(), BreakKind::Short);

        // Complete 2 real short breaks
        for expected_cycle in 1..=2 {
            fsm.reduce(StateEvent::TriggerRest {
                kind: BreakKind::Short,
                trial: false,
            });
            for _ in 0..fsm.config.short_break_duration_sec {
                fsm.reduce(tick(0, false, false));
            }
            assert_eq!(fsm.short_cycle_count, expected_cycle);
            let gen = fsm.phase_generation;
            fsm.reduce(StateEvent::FinishDismiss { gen });
        }

        // 3rd break is Long, status remains Active
        assert_eq!(fsm.next_break_kind(), BreakKind::Long);
        assert_eq!(fsm.snapshot().status, GlobalStatus::Active);
        assert_eq!(fsm.stats.short_completed, 2);

        // Complete the long break -> wraps back to Short cycle 0
        fsm.reduce(StateEvent::TriggerRest {
            kind: BreakKind::Long,
            trial: false,
        });
        for _ in 0..fsm.config.long_break_duration_sec {
            fsm.reduce(tick(0, false, false));
        }
        assert_eq!(fsm.short_cycle_count, 0);
        assert_eq!(fsm.stats.long_completed, 1);
        assert_eq!(fsm.next_break_kind(), BreakKind::Short);
    }

    #[test]
    fn system_wake_resets_timers_preserving_manual_pause() {
        let mut fsm = test_fsm();
        fsm.next_break_sec = 100;
        fsm.short_cycle_count = 2;
        fsm.reduce(StateEvent::TogglePause);

        fsm.reduce(StateEvent::SystemWake {
            today: "2026-12-11".into(),
            slept_sec: 600,
        });

        assert_eq!(fsm.state, MachineState::Paused);
        assert_eq!(fsm.next_break_sec, fsm.config.short_break_interval_min * 60);
        assert_eq!(fsm.short_cycle_count, 0);
    }

    #[test]
    fn reconcile_elapsed_handles_screen_off_1m_and_5m_resets() {
        let mut fsm = test_fsm();
        fsm.next_break_sec = 300;
        fsm.next_blink_sec = 90;
        fsm.short_cycle_count = 2;

        // 30s active wall elapsed with 0s screen off -> advances countdown & focus
        fsm.reduce(StateEvent::ReconcileElapsed {
            today: "2026-12-11".into(),
            wall_elapsed_sec: 30,
            screen_off_sec: 0,
        });
        assert_eq!(fsm.next_break_sec, 270);
        assert_eq!(fsm.next_blink_sec, 60);
        assert_eq!(fsm.stats.active_focus_sec, 30);

        // 75s screen off -> resets 20m break & 3m blink, preserves long cycle count
        fsm.reduce(StateEvent::ReconcileElapsed {
            today: "2026-12-11".into(),
            wall_elapsed_sec: 75,
            screen_off_sec: 75,
        });
        assert_eq!(fsm.next_break_sec, 1200);
        assert_eq!(fsm.next_blink_sec, 180);
        assert_eq!(fsm.short_cycle_count, 2);

        // 300s screen off -> also resets long cycle count
        fsm.reduce(StateEvent::ReconcileElapsed {
            today: "2026-12-11".into(),
            wall_elapsed_sec: 300,
            screen_off_sec: 300,
        });
        assert_eq!(fsm.short_cycle_count, 0);
    }

    #[test]
    fn compute_upcoming_reminders_follows_20_40_60_rhythm() {
        let mut fsm = test_fsm();
        fsm.next_break_sec = 600;
        fsm.short_cycle_count = 0;

        let list = fsm.compute_upcoming_reminders(1_000_000, 4);
        assert_eq!(list.len(), 4);
        assert_eq!(list[0].kind, BreakKind::Short);
        assert_eq!(list[0].trigger_at_epoch_ms, 1_600_000);
        assert_eq!(list[1].kind, BreakKind::Short);
        assert_eq!(list[2].kind, BreakKind::Long);
        assert_eq!(list[2].duration_sec, 300);
        assert_eq!(list[3].kind, BreakKind::Short);
    }

    #[test]
    fn restore_runtime_state_handles_recent_and_stale_snapshots() {
        let mut fsm = test_fsm();
        let rt = RuntimeState {
            date: "2026-12-11".into(),
            next_break_sec: 500,
            next_blink_sec: 100,
            short_cycle_count: 2,
            paused: false,
            saved_at_epoch_ms: 10_000_000,
            ..RuntimeState::default()
        };
        fsm.restore_runtime_state(rt.clone(), 10_020_000, "2026-12-11");
        assert_eq!(fsm.next_break_sec, 480);
        assert_eq!(fsm.next_blink_sec, 80);
        assert_eq!(fsm.short_cycle_count, 2);

        let mut fsm2 = test_fsm();
        fsm2.restore_runtime_state(rt, 10_400_000, "2026-12-11");
        assert_eq!(fsm2.next_break_sec, 1200);
        assert_eq!(fsm2.short_cycle_count, 0);
    }

    #[test]
    fn reset_timer_restores_cycle_and_resumes() {
        let mut fsm = test_fsm();
        fsm.next_break_sec = 123;
        fsm.next_blink_sec = 45;
        fsm.reduce(StateEvent::TogglePause);

        let fx = fsm.reduce(StateEvent::ResetTimer);
        assert_eq!(fsm.state, MachineState::Active);
        assert_eq!(fsm.next_break_sec, fsm.config.short_break_interval_min * 60);
        assert_eq!(fsm.next_blink_sec, fsm.config.blink_interval_sec);
        assert!(fx.transition.is_some());
    }

    #[test]
    fn fast_forward_sets_timers_without_mutating_stats_or_cycle() {
        let mut fsm = test_fsm();
        fsm.short_cycle_count = 2;
        fsm.stats.short_completed = 3;
        fsm.reduce(StateEvent::TogglePause);

        let fx = fsm.reduce(StateEvent::FastForward {
            break_sec: Some(20),
            blink_sec: Some(5),
        });
        assert_eq!(fsm.state, MachineState::Active);
        assert_eq!(fsm.next_break_sec, 20);
        assert_eq!(fsm.next_blink_sec, 5);
        assert_eq!(fsm.short_cycle_count, 2);
        assert_eq!(fsm.stats.short_completed, 3);
        assert_eq!(
            fx.transition.as_ref().map(|t| t.reason.as_str()),
            Some("debug_fast_forward")
        );
    }

    #[test]
    fn onboarding_holds_paused_until_completed() {
        let mut cfg = AppConfig::default();
        cfg.onboarding_completed = false;
        let mut stats = TodayStats::default();
        stats.date = "2026-12-11".to_string();
        let mut fsm = FsmCore::new(cfg, stats, 1);

        assert_eq!(fsm.snapshot().status, GlobalStatus::Paused);
        let initial_break = fsm.next_break_sec;
        let initial_blink = fsm.next_blink_sec;

        fsm.reduce(tick(0, false, false));
        assert_eq!(fsm.snapshot().status, GlobalStatus::Paused);
        assert_eq!(fsm.next_break_sec, initial_break);
        assert_eq!(fsm.next_blink_sec, initial_blink);
        assert_eq!(fsm.stats.active_focus_sec, 0);

        let fx = fsm.reduce(StateEvent::CompleteOnboarding);
        assert_eq!(fsm.snapshot().status, GlobalStatus::Active);
        assert!(fsm.config.onboarding_completed);
        assert_eq!(fsm.next_break_sec, fsm.config.short_break_interval_min * 60);
        assert_eq!(fsm.next_blink_sec, fsm.config.blink_interval_sec);
        assert!(fx.persist_config);
        assert!(fx.persist_runtime);
        assert_eq!(
            fx.transition.as_ref().map(|t| t.reason.as_str()),
            Some("onboarding_completed")
        );
    }

    // ----------------------------------------------------------------------------------------
    // One-shot postpone + escalating hold-to-skip friction
    // ----------------------------------------------------------------------------------------

    /// Drive the FSM into the automatic pre-break preview for the given kind.
    fn enter_preview(fsm: &mut FsmCore, kind: BreakKind) {
        fsm.short_cycle_count = match kind {
            BreakKind::Short => 0,
            BreakKind::Long => fsm.config.long_break_every_n_short - 1,
        };
        fsm.next_blink_sec = 999;
        fsm.next_break_sec = fsm.config.preview_duration_sec + 1;
        fsm.reduce(tick(0, false, false));
        assert!(matches!(fsm.state, MachineState::Preview { trial: false, .. }));
        assert_eq!(fsm.next_break_kind(), kind);
    }

    fn tick_until_preview(fsm: &mut FsmCore) {
        for _ in 0..1000 {
            if matches!(fsm.state, MachineState::Preview { .. }) {
                return;
            }
            fsm.reduce(tick(0, false, false));
        }
        panic!("preview never started");
    }

    fn skip_fully(fsm: &mut FsmCore) {
        let fx = fsm.reduce(StateEvent::SkipRest { force: false });
        if let Some(gen) = fx.schedule_dismiss_finish {
            fsm.reduce(StateEvent::FinishDismiss { gen });
        }
    }

    fn preview_can_postpone(fsm: &FsmCore) -> bool {
        match fsm.snapshot().phase {
            Phase::Preview { can_postpone, .. } => can_postpone,
            other => panic!("expected preview phase, got {:?}", other),
        }
    }

    #[test]
    fn postpone_from_preview_returns_to_active_with_short_delay() {
        let mut fsm = test_fsm();
        enter_preview(&mut fsm, BreakKind::Short);
        assert!(preview_can_postpone(&fsm));
        if let Phase::Preview { postpone_sec, .. } = fsm.snapshot().phase {
            assert_eq!(postpone_sec, POSTPONE_SHORT_SEC);
        }

        let fx = fsm.reduce(StateEvent::PostponeBreak);
        assert_eq!(fsm.state, MachineState::Active);
        assert_eq!(fsm.next_break_sec, POSTPONE_SHORT_SEC);
        assert_eq!(fsm.stats.short_postponed, 1);
        assert_eq!(fsm.stats.short_skipped, 0);
        assert_eq!(fsm.consecutive_skips, 0);
        assert!(fx.persist_stats);
        assert!(fx.persist_runtime);
        assert!(fx.sync_windows);
        assert_eq!(
            fx.transition.as_ref().map(|t| t.reason.as_str()),
            Some("break_postponed")
        );
        assert_eq!(
            fsm.snapshot().postponed,
            Some(PostponeInfo {
                kind: BreakKind::Short,
                remaining_sec: POSTPONE_SHORT_SEC,
                total_sec: POSTPONE_SHORT_SEC,
            })
        );
    }

    #[test]
    fn postpone_is_one_shot_per_break() {
        let mut fsm = test_fsm();
        enter_preview(&mut fsm, BreakKind::Short);
        fsm.reduce(StateEvent::PostponeBreak);

        tick_until_preview(&mut fsm);
        assert!(!preview_can_postpone(&fsm));
        // Capsule keeps the postpone-scale countdown during the final preview.
        let info = fsm.snapshot().postponed.expect("postponed info during final preview");
        assert_eq!(info.remaining_sec, fsm.config.preview_duration_sec);
        assert_eq!(info.total_sec, POSTPONE_SHORT_SEC);

        let before = fsm.state.clone();
        let fx = fsm.reduce(StateEvent::PostponeBreak);
        assert_eq!(fsm.state, before);
        assert!(fx.transition.is_none());
        assert_eq!(fsm.stats.short_postponed, 1);
    }

    #[test]
    fn completing_rest_rearms_postpone() {
        let mut fsm = test_fsm();
        enter_preview(&mut fsm, BreakKind::Short);
        fsm.reduce(StateEvent::PostponeBreak);
        tick_until_preview(&mut fsm);

        for _ in 0..fsm.config.preview_duration_sec {
            fsm.reduce(tick(0, false, false));
        }
        assert!(fsm.state.is_resting());
        assert!(!fsm.postpone_used);
        assert!(fsm.snapshot().postponed.is_none());

        let mut dismiss_gen = None;
        for _ in 0..fsm.config.short_break_duration_sec {
            let fx = fsm.reduce(tick(0, false, false));
            if fx.schedule_dismiss_finish.is_some() {
                dismiss_gen = fx.schedule_dismiss_finish;
            }
        }
        fsm.reduce(StateEvent::FinishDismiss {
            gen: dismiss_gen.expect("rest completed"),
        });
        assert_eq!(fsm.stats.short_completed, 1);

        enter_preview(&mut fsm, BreakKind::Short);
        assert!(preview_can_postpone(&fsm));
    }

    #[test]
    fn long_break_postpones_two_minutes_and_stays_long() {
        let mut fsm = test_fsm();
        enter_preview(&mut fsm, BreakKind::Long);
        fsm.reduce(StateEvent::PostponeBreak);
        assert_eq!(fsm.next_break_sec, POSTPONE_LONG_SEC);
        assert_eq!(fsm.stats.long_postponed, 1);

        tick_until_preview(&mut fsm);
        assert!(matches!(
            fsm.state,
            MachineState::Preview {
                kind: BreakKind::Long,
                ..
            }
        ));
    }

    #[test]
    fn resets_and_skips_rearm_postpone() {
        // Manual reset
        let mut fsm = test_fsm();
        enter_preview(&mut fsm, BreakKind::Short);
        fsm.reduce(StateEvent::PostponeBreak);
        fsm.reduce(StateEvent::ResetTimer);
        assert!(!fsm.postpone_used);
        assert!(fsm.snapshot().postponed.is_none());

        // 5-minute natural idle reset
        let mut fsm = test_fsm();
        enter_preview(&mut fsm, BreakKind::Short);
        fsm.reduce(StateEvent::PostponeBreak);
        fsm.reduce(tick(IDLE_NATURAL_RESET_SEC, false, false));
        assert!(!fsm.postpone_used);

        // 1-minute screen lock
        let mut fsm = test_fsm();
        enter_preview(&mut fsm, BreakKind::Short);
        fsm.reduce(StateEvent::PostponeBreak);
        for _ in 0..LOCK_SHORT_RESET_SEC {
            fsm.reduce(tick(0, false, true));
        }
        assert!(!fsm.postpone_used);

        // Skipping the final preview
        let mut fsm = test_fsm();
        enter_preview(&mut fsm, BreakKind::Short);
        fsm.reduce(StateEvent::PostponeBreak);
        tick_until_preview(&mut fsm);
        skip_fully(&mut fsm);
        assert!(!fsm.postpone_used);
        assert_eq!(fsm.stats.short_skipped, 1);
        assert_eq!(fsm.consecutive_skips, 1);
    }

    #[test]
    fn trial_preview_postpone_just_closes_demo() {
        let mut fsm = test_fsm();
        fsm.reduce(StateEvent::TogglePause);
        fsm.reduce(StateEvent::TriggerPreview {
            kind: BreakKind::Short,
            trial: true,
        });
        assert!(preview_can_postpone(&fsm));

        let fx = fsm.reduce(StateEvent::PostponeBreak);
        assert_eq!(fsm.state, MachineState::Paused);
        assert!(!fsm.postpone_used);
        assert_eq!(fsm.stats.short_postponed, 0);
        assert!(!fx.persist_stats);
    }

    #[test]
    fn postponed_capsule_hides_while_suppressed_and_returns() {
        let mut fsm = test_fsm();
        enter_preview(&mut fsm, BreakKind::Short);
        fsm.reduce(StateEvent::PostponeBreak);
        assert!(fsm.snapshot().postponed.is_some());

        let fx_fs = fsm.reduce(tick(0, true, false));
        assert_eq!(fsm.snapshot().status, GlobalStatus::FullscreenDnd);
        assert!(fsm.snapshot().postponed.is_none());
        assert!(fx_fs.sync_windows);

        let fx_back = fsm.reduce(tick(0, false, false));
        assert!(fsm.snapshot().postponed.is_some());
        assert!(fx_back.sync_windows);
    }

    #[test]
    fn runtime_state_round_trip_keeps_postpone_and_skips() {
        let mut fsm = test_fsm();
        enter_preview(&mut fsm, BreakKind::Short);
        fsm.reduce(StateEvent::PostponeBreak);
        fsm.consecutive_skips = 2;
        let now = 1_000_000u64;
        let rt = fsm.to_runtime_state(now);
        assert!(rt.postpone_used);
        assert_eq!(rt.consecutive_skips, 2);

        let mut fresh = test_fsm();
        fresh.restore_runtime_state(rt.clone(), now + 10_000, "2026-12-11");
        assert!(fresh.postpone_used);
        assert_eq!(fresh.consecutive_skips, 2);
        assert_eq!(fresh.skip_hold_ms(), 5000);

        let mut later = test_fsm();
        later.restore_runtime_state(
            rt.clone(),
            now + (LOCK_SHORT_RESET_SEC as u64 + 5) * 1000,
            "2026-12-11",
        );
        assert!(!later.postpone_used);
        assert_eq!(later.consecutive_skips, 2);

        let mut next_day = test_fsm();
        next_day.restore_runtime_state(rt, now + 10_000, "2026-12-12");
        assert_eq!(next_day.consecutive_skips, 0);
    }

    #[test]
    fn skip_hold_escalates_and_resets_after_completed_rest() {
        let mut fsm = test_fsm();
        assert_eq!(fsm.snapshot().skip_hold_ms, 1500);

        let mut seen = Vec::new();
        for _ in 0..4 {
            fsm.reduce(StateEvent::TriggerRest {
                kind: BreakKind::Short,
                trial: false,
            });
            skip_fully(&mut fsm);
            seen.push(fsm.snapshot().skip_hold_ms);
        }
        assert_eq!(seen, vec![3000, 5000, 5000, 5000]);

        // Postponing never adds friction.
        enter_preview(&mut fsm, BreakKind::Short);
        fsm.reduce(StateEvent::PostponeBreak);
        assert_eq!(fsm.consecutive_skips, 4);

        // Completing one rest resets back to 1.5s.
        fsm.reduce(StateEvent::TriggerRest {
            kind: BreakKind::Short,
            trial: false,
        });
        for _ in 0..fsm.config.short_break_duration_sec {
            fsm.reduce(tick(0, false, false));
        }
        assert_eq!(fsm.consecutive_skips, 0);
        assert_eq!(fsm.snapshot().skip_hold_ms, 1500);
    }

    #[test]
    fn trial_skip_does_not_add_friction() {
        let mut fsm = test_fsm();
        fsm.reduce(StateEvent::TriggerRest {
            kind: BreakKind::Short,
            trial: true,
        });
        skip_fully(&mut fsm);
        assert_eq!(fsm.consecutive_skips, 0);
        assert_eq!(fsm.snapshot().skip_hold_ms, 1500);
    }

    #[test]
    fn long_away_and_new_day_reset_skip_friction() {
        let mut fsm = test_fsm();
        fsm.consecutive_skips = 3;
        for _ in 0..LOCK_LONG_RESET_SEC {
            fsm.reduce(tick(0, false, true));
        }
        assert_eq!(fsm.consecutive_skips, 0);

        let mut fsm = test_fsm();
        fsm.consecutive_skips = 3;
        fsm.reduce(StateEvent::Tick {
            today: "2026-12-12".into(),
            idle_sec: 0,
            fullscreen_now: false,
            screen_locked: false,
            system_dnd: false,
        });
        assert_eq!(fsm.consecutive_skips, 0);
    }
}
