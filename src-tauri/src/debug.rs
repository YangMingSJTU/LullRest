//! Decoupled runtime debug hub.
//!
//! Disabled by default (`enabled = false` in memory only, never persisted to disk)
//! with a lock-free atomic fast path so normal ticks incur zero extra overhead.

use std::collections::VecDeque;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};

use crate::state::{lock_or_recover, GlobalStatus, StateTransition};

pub const EVENT_DEBUG_CHANGED: &str = "lullrest://debug";
const MAX_DEBUG_LOGS: usize = 30;

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DebugSensors {
    pub idle_sec: u32,
    pub fullscreen_now: bool,
    pub screen_locked: bool,
    pub foreground_class: String,
    pub foreground_title: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TransitionLogEntry {
    pub time: String,
    pub from: GlobalStatus,
    pub to: GlobalStatus,
    pub reason: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DebugSnapshot {
    pub enabled: bool,
    pub sensors: DebugSensors,
    pub logs: Vec<TransitionLogEntry>,
    pub debug_hotkey_hint: String,
}

#[derive(Default)]
struct DebugInner {
    sensors: DebugSensors,
    logs: VecDeque<TransitionLogEntry>,
}

impl DebugInner {
    fn push_log(&mut self, entry: TransitionLogEntry) {
        self.logs.push_front(entry);
        while self.logs.len() > MAX_DEBUG_LOGS {
            self.logs.pop_back();
        }
    }
}

pub struct DebugHub {
    enabled: AtomicBool,
    inner: Mutex<DebugInner>,
}

impl DebugHub {
    pub fn new() -> Self {
        Self {
            enabled: AtomicBool::new(false),
            inner: Mutex::new(DebugInner::default()),
        }
    }

    pub fn is_enabled(&self) -> bool {
        self.enabled.load(Ordering::Relaxed)
    }

    fn debug_hotkey_hint() -> String {
        #[cfg(target_os = "macos")]
        {
            "Cmd+Alt+Shift+1/2/3/4".to_string()
        }
        #[cfg(not(target_os = "macos"))]
        {
            "Ctrl+Alt+Shift+1/2/3/4".to_string()
        }
    }

    fn build_snapshot(enabled: bool, inner: &DebugInner) -> DebugSnapshot {
        if !enabled {
            return DebugSnapshot {
                enabled: false,
                sensors: DebugSensors::default(),
                logs: Vec::new(),
                debug_hotkey_hint: Self::debug_hotkey_hint(),
            };
        }
        DebugSnapshot {
            enabled: true,
            sensors: inner.sensors.clone(),
            logs: inner.logs.iter().cloned().collect(),
            debug_hotkey_hint: Self::debug_hotkey_hint(),
        }
    }

    pub fn snapshot(&self) -> DebugSnapshot {
        let enabled = self.is_enabled();
        let guard = lock_or_recover(&self.inner);
        Self::build_snapshot(enabled, &guard)
    }

    pub fn set_enabled(&self, enabled: bool) -> DebugSnapshot {
        self.enabled.store(enabled, Ordering::SeqCst);
        let mut guard = lock_or_recover(&self.inner);
        if !enabled {
            guard.logs.clear();
            guard.sensors = DebugSensors::default();
        }
        Self::build_snapshot(enabled, &guard)
    }

    pub fn clear_logs(&self) -> DebugSnapshot {
        let mut guard = lock_or_recover(&self.inner);
        guard.logs.clear();
        Self::build_snapshot(self.is_enabled(), &guard)
    }

    pub fn record_transition(&self, app: &AppHandle, tr: &StateTransition) {
        if !self.is_enabled() {
            return;
        }
        let snap = {
            let mut guard = lock_or_recover(&self.inner);
            guard.push_log(TransitionLogEntry {
                time: crate::system::local_time_hms(),
                from: tr.from,
                to: tr.to,
                reason: tr.reason.to_string(),
            });
            Self::build_snapshot(true, &guard)
        };
        Self::emit_to_main(app, &snap);
    }

    pub fn record_sensors(
        &self,
        app: &AppHandle,
        idle_sec: u32,
        fullscreen_now: bool,
        screen_locked: bool,
        foreground_class: String,
        foreground_title: String,
    ) {
        if !self.is_enabled() {
            return;
        }
        let next = DebugSensors {
            idle_sec,
            fullscreen_now,
            screen_locked,
            foreground_class,
            foreground_title,
        };
        let maybe_snap = {
            let mut guard = lock_or_recover(&self.inner);
            if guard.sensors == next {
                None
            } else {
                guard.sensors = next;
                Some(Self::build_snapshot(true, &guard))
            }
        };
        if let Some(snap) = maybe_snap {
            Self::emit_to_main(app, &snap);
        }
    }

    pub fn emit_to_main(app: &AppHandle, snap: &DebugSnapshot) {
        if let Some(win) = app.get_webview_window("main") {
            #[cfg(not(any(target_os = "android", target_os = "ios")))]
            let should_emit = win.is_visible().unwrap_or(false);
            #[cfg(any(target_os = "android", target_os = "ios"))]
            let should_emit = true;
            if should_emit {
                let _ = win.emit(EVENT_DEBUG_CHANGED, snap);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_entry(i: usize) -> TransitionLogEntry {
        TransitionLogEntry {
            time: format!("12:00:{:02}", i),
            from: GlobalStatus::Active,
            to: GlobalStatus::Paused,
            reason: format!("event_{}", i),
        }
    }

    #[test]
    fn disabled_by_default_and_ignores_records() {
        let hub = DebugHub::new();
        assert!(!hub.is_enabled());
        let snap = hub.snapshot();
        assert!(!snap.enabled);
        assert!(snap.logs.is_empty());
        assert_eq!(snap.sensors, DebugSensors::default());
    }

    #[test]
    fn log_ring_buffer_caps_at_30_newest_first() {
        let hub = DebugHub::new();
        hub.set_enabled(true);
        {
            let mut guard = lock_or_recover(&hub.inner);
            for i in 0..35 {
                guard.push_log(sample_entry(i));
            }
        }
        let snap = hub.snapshot();
        assert!(snap.enabled);
        assert_eq!(snap.logs.len(), MAX_DEBUG_LOGS);
        assert_eq!(snap.logs[0].reason, "event_34");
        assert_eq!(snap.logs[29].reason, "event_5");

        let cleared = hub.clear_logs();
        assert!(cleared.logs.is_empty());

        let disabled = hub.set_enabled(false);
        assert!(!disabled.enabled);
        assert!(disabled.logs.is_empty());
    }
}
