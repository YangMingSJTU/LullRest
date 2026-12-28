pub mod overlay;
pub mod shortcuts;
pub mod tray;

use tauri::{AppHandle, Emitter, Manager};

use crate::fsm::TransitionEffects;
use crate::platform::SensorReading;
use crate::state::{
    AppSnapshot, Phase, PlatformCapabilities, EVENT_STATE_CHANGED, EVENT_STATE_TRANSITION,
};
use crate::system;

pub fn capabilities() -> PlatformCapabilities {
    let platform = if cfg!(target_os = "windows") {
        "windows"
    } else if cfg!(target_os = "macos") {
        "macos"
    } else {
        "linux"
    };

    PlatformCapabilities {
        platform: platform.to_string(),
        is_mobile: false,
        supports_window_controls: true,
        supports_multi_window: true,
        supports_global_shortcuts: true,
        supports_autostart: true,
        supports_fullscreen_dnd: true,
        supports_system_dnd: false,
        supports_system_overlay: true,
        supports_live_capsule: false,
    }
}

pub fn ensure_monitors(app: &AppHandle) -> usize {
    overlay::ensure_monitor_windows(app)
}

pub fn apply_effects(app: &AppHandle, fx: &TransitionEffects, snap: &AppSnapshot) {
    if let Some(enable) = fx.escape_hotkey {
        shortcuts::set_escape_hotkey(app, enable);
    }
    if fx.sync_windows {
        overlay::sync_windows_for_phase(
            app,
            &snap.phase,
            snap.config.show_capsule,
            snap.postponed.is_some(),
        );
    }
}

pub fn emit_snapshot(app: &AppHandle, snap: &AppSnapshot, force_aux: bool) {
    let overlay_active = force_aux || !matches!(snap.phase, Phase::Idle);
    let capsule_active =
        force_aux || matches!(snap.phase, Phase::Preview { .. }) || snap.postponed.is_some();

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

pub fn emit_transition(app: &AppHandle, tr: &crate::state::StateTransition) {
    if let Some(win) = app.get_webview_window("main") {
        if win.is_visible().unwrap_or(false) {
            let _ = win.emit(EVENT_STATE_TRANSITION, tr);
        }
    }
}

pub fn refresh_status_surface(app: &AppHandle, snap: &AppSnapshot) {
    tray::refresh_tray_status(app, snap);
}

pub fn poll_sensors(_app: &AppHandle, include_fg: bool) -> SensorReading {
    let (fg_class, fg_title) = if include_fg {
        system::foreground_window_info()
    } else {
        (String::new(), String::new())
    };
    SensorReading {
        idle_sec: system::idle_seconds(),
        fullscreen_now: system::is_fullscreen_or_dnd_active(),
        screen_locked: system::is_screen_locked(),
        system_dnd: false,
        foreground_class: fg_class,
        foreground_title: fg_title,
    }
}
