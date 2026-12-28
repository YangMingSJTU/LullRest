use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum NativeMobileEvent {
    ScreenOff,
    ScreenOn {
        #[serde(rename = "screenOffSec")]
        screen_off_sec: u32,
    },
    AppPaused,
    AppResumed {
        #[serde(rename = "wallElapsedSec")]
        wall_elapsed_sec: u32,
        #[serde(rename = "screenOffSec")]
        screen_off_sec: u32,
    },
    TogglePause,
    TriggerRestNow,
    /// Pre-break capsule "Rest now" tapped on the native overlay; honors the preview's kind/trial.
    PreviewRestNow,
    ExtendRest {
        #[serde(rename = "extraSec")]
        extra_sec: u32,
    },
    SkipRest,
    /// One-shot pre-break postpone (preview capsule / shade action).
    PostponeBreak,
    PermissionsChanged,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveCapsulePayload {
    pub status: String,
    pub phase_type: String,
    pub break_kind: String,
    pub remaining_sec: u32,
    pub total_sec: u32,
    pub target_epoch_ms: u64,
    pub paused: bool,
    pub title: String,
    pub body: String,
    pub short_critical_text: String,
    pub pause_label: String,
    pub resume_label: String,
    pub rest_now_label: String,
    pub skip_label: String,
    /// Non-empty during a postponable preview: adds a one-shot "Postpone" shade action.
    #[serde(default)]
    pub postpone_label: String,
    /// Adds a "Rest now" shade action (preview and postponed countdown).
    #[serde(default)]
    pub rest_now_action: bool,
    /// When true, render a minimized, silent notification (no status bar icon) instead of the full card.
    pub minimal: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemOverlayPayload {
    pub enabled: bool,
    pub phase_type: String,
    pub break_kind: String,
    pub blink_seq: u64,
    pub remaining_sec: u32,
    pub total_sec: u32,
    pub elapsed_sec: u32,
    pub trial: bool,
    pub dim_opacity: f32,
    pub vignette_intensity: f32,
    pub badge_text: String,
    pub title_text: String,
    pub subtitle_text: String,
    pub breath_text: String,
    pub extend_text: String,
    pub skip_hold_text: String,
    pub skip_holding_text: String,
    pub skip_trial_text: String,
    /// Hold-to-skip duration (escalates with consecutive skips).
    #[serde(default)]
    pub skip_hold_ms: u32,
    pub show_capsule: bool,
    pub capsule_text: String,
    pub capsule_rest_now_text: String,
    /// Non-empty when the preview capsule should offer the one-shot postpone button.
    #[serde(default)]
    pub capsule_postpone_text: String,
    pub skip_hint_text: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BreakNotificationPayload {
    pub break_kind: String,
    pub duration_sec: u32,
    pub title: String,
    pub body: String,
    pub sound_enabled: bool,
    pub action_skip_label: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScheduledReminderPayload {
    pub trigger_at_epoch_ms: u64,
    pub kind: String,
    pub duration_sec: u32,
    pub title: String,
    pub body: String,
    pub sound_enabled: bool,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct MobilePermissionsPayload {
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

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct MobileSensorPayload {
    pub screen_locked: bool,
    pub system_dnd: bool,
    pub in_call: bool,
}
