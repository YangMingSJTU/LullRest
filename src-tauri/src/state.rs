use serde::{Deserialize, Serialize};
use std::sync::{Mutex, MutexGuard};

// Fixed evidence-based health rhythm constants:
// - 20-20-20 Eye Care Rule (AAO / AOA): every 20 min, look 20 ft (6m) away for 20 sec.
// - Sedentary Movement Break (Columbia University BJSM office study): 5 min movement every 60 min (aligned on 3rd short break).
// - Conscious Blink Cue: gentle edge cue every 3 min to replenish tear film.
pub const SCIENTIFIC_BLINK_INTERVAL_SEC: u32 = 180;
pub const SCIENTIFIC_SHORT_INTERVAL_MIN: u32 = 20;
pub const SCIENTIFIC_SHORT_DURATION_SEC: u32 = 20;
pub const SCIENTIFIC_LONG_EVERY_N_SHORT: u32 = 3;
pub const SCIENTIFIC_LONG_DURATION_SEC: u32 = 300; // 5 minutes
pub const SCIENTIFIC_PREVIEW_DURATION_SEC: u32 = 15;
pub const SCIENTIFIC_SNOOZE_DURATION_MIN: u32 = 5;
pub const SCIENTIFIC_GUARD_SECONDS: u32 = 0;

// One-shot pre-break postpone: lets the user wrap up the current task once per break.
pub const POSTPONE_SHORT_SEC: u32 = 60;
pub const POSTPONE_LONG_SEC: u32 = 120;

// Escalating hold-to-skip friction keyed by consecutive skips (capped so emergencies can still exit).
pub const SKIP_HOLD_TIERS_MS: [u32; 3] = [1500, 3000, 5000];

pub const LOCK_SHORT_RESET_SEC: u32 = 60; // 1 min screen lock / screensaver -> reset 20m eye timer
pub const LOCK_LONG_RESET_SEC: u32 = 300; // 5 min screen lock / screensaver -> also reset 60m cycle
pub const IDLE_FREEZE_SEC: u32 = 180; // 3 min soft desktop idle -> freeze & backdate focus time without reset
pub const IDLE_NATURAL_RESET_SEC: u32 = 300; // 5 min soft desktop idle -> natural break reset
pub const FULLSCREEN_IDLE_FALLBACK_SEC: u32 = 900; // 15 min untouched in fullscreen -> fallback away reset
pub const FULLSCREEN_EXIT_BUFFER_SEC: u32 = 30; // 30s grace buffer after leaving fullscreen
pub const WAKE_SHORT_RESET_SEC: u32 = 60; // 1 min system sleep -> reset 20m eye timer
pub const WAKE_LONG_RESET_SEC: u32 = 300; // 5 min system sleep -> also reset 60m cycle

/// Recover cleanly from a poisoned mutex instead of panicking the whole application.
pub fn lock_or_recover<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    match mutex.lock() {
        Ok(guard) => guard,
        Err(poisoned) => poisoned.into_inner(),
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum BreakKind {
    Short,
    Long,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum SuppressReason {
    None,
    Idle,
    Fullscreen,
    SystemDnd,
}

/// Authoritative top-level status derived directly from the global FSM.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum GlobalStatus {
    Active,
    Paused,
    FullscreenDnd,
    SystemDnd,
    IdlePaused,
    Preview,
    Resting,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StateTransition {
    pub from: GlobalStatus,
    pub to: GlobalStatus,
    pub reason: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum Phase {
    Idle,
    Blink {
        seq: u64,
        #[serde(default)]
        trial: bool,
    },
    Preview {
        kind: BreakKind,
        #[serde(rename = "remainingSec")]
        remaining_sec: u32,
        #[serde(rename = "totalSec")]
        total_sec: u32,
        #[serde(default)]
        trial: bool,
        /// Whether the one-shot postpone is still available for this break.
        #[serde(rename = "canPostpone", default)]
        can_postpone: bool,
        /// Postpone length for this break kind (60s short / 120s long).
        #[serde(rename = "postponeSec", default)]
        postpone_sec: u32,
    },
    Resting {
        kind: BreakKind,
        #[serde(rename = "remainingSec")]
        remaining_sec: u32,
        #[serde(rename = "totalSec")]
        total_sec: u32,
        #[serde(rename = "elapsedSec")]
        elapsed_sec: u32,
        #[serde(rename = "guardActive")]
        guard_active: bool,
        #[serde(default)]
        trial: bool,
    },
    Dismissing {
        kind: BreakKind,
        completed: bool,
        #[serde(default)]
        trial: bool,
    },
}

pub fn default_pause_shortcut() -> String {
    #[cfg(target_os = "macos")]
    {
        "Super+Alt+P".to_string()
    }
    #[cfg(not(target_os = "macos"))]
    {
        "Ctrl+Alt+P".to_string()
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AppConfig {
    pub blink_enabled: bool,
    pub blink_interval_sec: u32,
    pub short_break_interval_min: u32,
    pub short_break_duration_sec: u32,
    pub long_break_every_n_short: u32,
    pub long_break_duration_sec: u32,
    pub preview_duration_sec: u32,
    pub snooze_duration_min: u32,
    // Legacy compatibility field; unified 1.5s hold-to-skip replaces strict locking across all platforms.
    pub strict_mode: bool,
    pub guard_seconds: u32,
    pub sound_enabled: bool,
    pub sound_volume: f32,
    pub dim_opacity: f32,
    pub vignette_intensity: f32,
    pub show_capsule: bool,
    pub fullscreen_dnd: bool,
    pub idle_auto_reset: bool,
    pub language: String,
    pub theme: String,
    pub pause_shortcut: String,
    // Mobile extensions (safe defaults when absent in desktop configs)
    pub mobile_overlay_enabled: bool,
    /// Android: full ongoing status card (true) vs. minimized silent foreground notification (false).
    pub mobile_status_card: bool,
    pub system_dnd_sync: bool,
    pub onboarding_completed: bool,
}

impl Default for AppConfig {
    fn default() -> Self {
        Self {
            blink_enabled: true,
            blink_interval_sec: SCIENTIFIC_BLINK_INTERVAL_SEC,
            short_break_interval_min: SCIENTIFIC_SHORT_INTERVAL_MIN,
            short_break_duration_sec: SCIENTIFIC_SHORT_DURATION_SEC,
            long_break_every_n_short: SCIENTIFIC_LONG_EVERY_N_SHORT,
            long_break_duration_sec: SCIENTIFIC_LONG_DURATION_SEC,
            preview_duration_sec: SCIENTIFIC_PREVIEW_DURATION_SEC,
            snooze_duration_min: SCIENTIFIC_SNOOZE_DURATION_MIN,
            strict_mode: false,
            guard_seconds: SCIENTIFIC_GUARD_SECONDS,
            sound_enabled: true,
            sound_volume: 0.55,
            dim_opacity: 0.88,
            vignette_intensity: 0.86,
            show_capsule: true,
            fullscreen_dnd: true,
            idle_auto_reset: true,
            language: "system".to_string(),
            theme: "system".to_string(),
            pause_shortcut: default_pause_shortcut(),
            mobile_overlay_enabled: cfg!(target_os = "android"),
            mobile_status_card: true,
            system_dnd_sync: true,
            onboarding_completed: !cfg!(any(target_os = "android", target_os = "ios")),
        }
    }
}

impl AppConfig {
    /// Enforce fixed evidence-based health rhythm constants regardless of persisted/incoming edits.
    pub fn enforce_scientific_rhythm(&mut self) {
        self.blink_interval_sec = SCIENTIFIC_BLINK_INTERVAL_SEC;
        self.short_break_interval_min = SCIENTIFIC_SHORT_INTERVAL_MIN;
        self.short_break_duration_sec = SCIENTIFIC_SHORT_DURATION_SEC;
        self.long_break_every_n_short = SCIENTIFIC_LONG_EVERY_N_SHORT;
        self.long_break_duration_sec = SCIENTIFIC_LONG_DURATION_SEC;
        self.preview_duration_sec = SCIENTIFIC_PREVIEW_DURATION_SEC;
        self.snooze_duration_min = SCIENTIFIC_SNOOZE_DURATION_MIN;
        self.strict_mode = false;
        self.guard_seconds = SCIENTIFIC_GUARD_SECONDS;
        self.dim_opacity = self.dim_opacity.clamp(0.55, 1.0);
        self.vignette_intensity = self.vignette_intensity.clamp(0.35, 1.0);
        self.sound_volume = self.sound_volume.clamp(0.05, 1.0);
        if self.pause_shortcut.trim().is_empty() {
            self.pause_shortcut = default_pause_shortcut();
        }
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct TodayStats {
    pub date: String,
    pub blink_count: u32,
    pub short_completed: u32,
    pub short_skipped: u32,
    pub long_completed: u32,
    pub long_skipped: u32,
    pub active_focus_sec: u32,
    pub short_postponed: u32,
    pub long_postponed: u32,
}

/// Countdown shown by the capsule while a postponed break is pending (including its final preview).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PostponeInfo {
    pub kind: BreakKind,
    pub remaining_sec: u32,
    pub total_sec: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSnapshot {
    pub config: AppConfig,
    pub status: GlobalStatus,
    pub is_trial: bool,
    pub phase: Phase,
    pub paused: bool,
    pub pause_remaining_sec: Option<u32>,
    pub suppress_reason: SuppressReason,
    pub next_blink_sec: u32,
    pub next_break_sec: u32,
    pub next_break_kind: BreakKind,
    pub short_cycle_count: u32,
    pub monitor_count: usize,
    pub chime_seq: u64,
    pub stats: TodayStats,
    pub postponed: Option<PostponeInfo>,
    pub skip_hold_ms: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlatformCapabilities {
    pub platform: String,
    pub is_mobile: bool,
    pub supports_window_controls: bool,
    pub supports_multi_window: bool,
    pub supports_global_shortcuts: bool,
    pub supports_autostart: bool,
    pub supports_fullscreen_dnd: bool,
    pub supports_system_dnd: bool,
    pub supports_system_overlay: bool,
    pub supports_live_capsule: bool,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct MobilePermissions {
    pub notifications_granted: bool,
    pub overlay_granted: bool,
    pub battery_optimization_ignored: bool,
    pub sdk_int: u32,
    pub is_tablet: bool,
    pub supports_live_capsule: bool,
    pub safe_top_px: f32,
    pub safe_bottom_px: f32,
    pub safe_left_px: f32,
    pub safe_right_px: f32,
    pub manufacturer: String,
}

#[allow(dead_code)]
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScheduledReminder {
    pub trigger_at_epoch_ms: u64,
    pub kind: BreakKind,
    pub duration_sec: u32,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct RuntimeState {
    pub date: String,
    pub next_break_sec: u32,
    pub next_blink_sec: u32,
    pub short_cycle_count: u32,
    pub paused: bool,
    pub saved_at_epoch_ms: u64,
    pub postpone_used: bool,
    pub consecutive_skips: u32,
}

pub const EVENT_STATE_CHANGED: &str = "lullrest://state";
pub const EVENT_STATE_TRANSITION: &str = "lullrest://transition";
#[allow(dead_code)]
pub const EVENT_NAVIGATE: &str = "lullrest://navigate";
#[allow(dead_code)]
pub const EVENT_ESC_HOLD: &str = "lullrest://esc-hold";
#[allow(dead_code)]
pub const EVENT_PERMISSIONS_CHANGED: &str = "lullrest://permissions-changed";
