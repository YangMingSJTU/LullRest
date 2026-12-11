use serde::{Deserialize, Serialize};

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
pub const SCIENTIFIC_GUARD_SECONDS: u32 = 2;

pub const IDLE_SHORT_RESET_SEC: u32 = 60; // 1 min idle -> pause & reset 20m eye timer
pub const IDLE_LONG_RESET_SEC: u32 = 300; // 5 min idle -> also reset 60m sedentary cycle
pub const FULLSCREEN_EXIT_BUFFER_SEC: u32 = 30; // 30s grace buffer after leaving fullscreen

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
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum Phase {
    Idle,
    Blink {
        seq: u64,
    },
    Preview {
        kind: BreakKind,
        #[serde(rename = "remainingSec")]
        remaining_sec: u32,
        #[serde(rename = "totalSec")]
        total_sec: u32,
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
    },
    Dismissing {
        kind: BreakKind,
        completed: bool,
    },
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
            dim_opacity: 0.90,
            vignette_intensity: 0.78,
            show_capsule: true,
            fullscreen_dnd: true,
            idle_auto_reset: true,
            language: "system".to_string(),
            theme: "system".to_string(),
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
        self.guard_seconds = SCIENTIFIC_GUARD_SECONDS;
        self.dim_opacity = self.dim_opacity.clamp(0.65, 0.96);
        self.vignette_intensity = self.vignette_intensity.clamp(0.35, 1.0);
        self.sound_volume = self.sound_volume.clamp(0.05, 1.0);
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
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSnapshot {
    pub config: AppConfig,
    pub phase: Phase,
    pub paused: bool,
    pub pause_remaining_sec: Option<u32>,
    pub suppress_reason: SuppressReason,
    pub next_blink_sec: u32,
    pub next_break_sec: u32,
    pub next_break_kind: BreakKind,
    pub short_cycle_count: u32,
    pub monitor_count: usize,
    pub stats: TodayStats,
}

pub const EVENT_STATE_CHANGED: &str = "lullrest://state";
pub const EVENT_NAVIGATE: &str = "lullrest://navigate";
