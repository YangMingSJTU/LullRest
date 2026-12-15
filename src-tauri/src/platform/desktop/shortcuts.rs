use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

use crate::scheduler::AppScheduler;
use crate::state::{default_pause_shortcut, lock_or_recover, BreakKind, EVENT_ESC_HOLD};

static ESCAPE_REGISTERED: AtomicBool = AtomicBool::new(false);
static DEBUG_HOTKEYS_ENABLED: AtomicBool = AtomicBool::new(false);
static ACTIVE_PAUSE_SHORTCUT: Mutex<Option<Shortcut>> = Mutex::new(None);

fn debug_modifiers() -> Modifiers {
    #[cfg(target_os = "macos")]
    {
        Modifiers::SUPER | Modifiers::ALT | Modifiers::SHIFT
    }
    #[cfg(not(target_os = "macos"))]
    {
        Modifiers::CONTROL | Modifiers::ALT | Modifiers::SHIFT
    }
}

fn parse_key_code(token: &str) -> Option<(Code, &'static str)> {
    match token.to_uppercase().as_str() {
        "A" => Some((Code::KeyA, "A")),
        "B" => Some((Code::KeyB, "B")),
        "C" => Some((Code::KeyC, "C")),
        "D" => Some((Code::KeyD, "D")),
        "E" => Some((Code::KeyE, "E")),
        "F" => Some((Code::KeyF, "F")),
        "G" => Some((Code::KeyG, "G")),
        "H" => Some((Code::KeyH, "H")),
        "I" => Some((Code::KeyI, "I")),
        "J" => Some((Code::KeyJ, "J")),
        "K" => Some((Code::KeyK, "K")),
        "L" => Some((Code::KeyL, "L")),
        "M" => Some((Code::KeyM, "M")),
        "N" => Some((Code::KeyN, "N")),
        "O" => Some((Code::KeyO, "O")),
        "P" => Some((Code::KeyP, "P")),
        "Q" => Some((Code::KeyQ, "Q")),
        "R" => Some((Code::KeyR, "R")),
        "S" => Some((Code::KeyS, "S")),
        "T" => Some((Code::KeyT, "T")),
        "U" => Some((Code::KeyU, "U")),
        "V" => Some((Code::KeyV, "V")),
        "W" => Some((Code::KeyW, "W")),
        "X" => Some((Code::KeyX, "X")),
        "Y" => Some((Code::KeyY, "Y")),
        "Z" => Some((Code::KeyZ, "Z")),
        "0" => Some((Code::Digit0, "0")),
        "1" => Some((Code::Digit1, "1")),
        "2" => Some((Code::Digit2, "2")),
        "3" => Some((Code::Digit3, "3")),
        "4" => Some((Code::Digit4, "4")),
        "5" => Some((Code::Digit5, "5")),
        "6" => Some((Code::Digit6, "6")),
        "7" => Some((Code::Digit7, "7")),
        "8" => Some((Code::Digit8, "8")),
        "9" => Some((Code::Digit9, "9")),
        "F1" => Some((Code::F1, "F1")),
        "F2" => Some((Code::F2, "F2")),
        "F3" => Some((Code::F3, "F3")),
        "F4" => Some((Code::F4, "F4")),
        "F5" => Some((Code::F5, "F5")),
        "F6" => Some((Code::F6, "F6")),
        "F7" => Some((Code::F7, "F7")),
        "F8" => Some((Code::F8, "F8")),
        "F9" => Some((Code::F9, "F9")),
        "F10" => Some((Code::F10, "F10")),
        "F11" => Some((Code::F11, "F11")),
        "F12" => Some((Code::F12, "F12")),
        "SPACE" => Some((Code::Space, "Space")),
        _ => None,
    }
}

/// Parses a shortcut string like "Ctrl+Alt+P" (1-2 modifiers + 1 primary key, max 3 keys total).
pub fn parse_custom_shortcut(spec: &str) -> Result<(Shortcut, String), String> {
    let mut mods = Modifiers::empty();
    let mut mod_count = 0usize;
    let mut key_opt: Option<(Code, &'static str)> = None;

    for raw in spec.split('+').map(|s| s.trim()).filter(|s| !s.is_empty()) {
        match raw.to_uppercase().as_str() {
            "CTRL" | "CONTROL" => {
                if !mods.contains(Modifiers::CONTROL) {
                    mods |= Modifiers::CONTROL;
                    mod_count += 1;
                }
            }
            "ALT" | "OPT" | "OPTION" => {
                if !mods.contains(Modifiers::ALT) {
                    mods |= Modifiers::ALT;
                    mod_count += 1;
                }
            }
            "SHIFT" => {
                if !mods.contains(Modifiers::SHIFT) {
                    mods |= Modifiers::SHIFT;
                    mod_count += 1;
                }
            }
            "SUPER" | "CMD" | "COMMAND" | "META" | "WIN" => {
                if !mods.contains(Modifiers::SUPER) {
                    mods |= Modifiers::SUPER;
                    mod_count += 1;
                }
            }
            _ => {
                if key_opt.is_some() {
                    return Err("Only one primary key is allowed".to_string());
                }
                key_opt = Some(
                    parse_key_code(raw)
                        .ok_or_else(|| format!("Unsupported key: {}", raw))?,
                );
            }
        }
    }

    let (code, key_name) = key_opt.ok_or_else(|| "Missing primary key".to_string())?;
    if mod_count == 0 {
        return Err("At least one modifier key is required".to_string());
    }
    if mod_count + 1 > 3 {
        return Err("Shortcut can use at most 3 keys".to_string());
    }

    let mut parts: Vec<&str> = Vec::with_capacity(3);
    if mods.contains(Modifiers::CONTROL) {
        parts.push("Ctrl");
    }
    if mods.contains(Modifiers::SUPER) {
        parts.push("Super");
    }
    if mods.contains(Modifiers::ALT) {
        parts.push("Alt");
    }
    if mods.contains(Modifiers::SHIFT) {
        parts.push("Shift");
    }
    parts.push(key_name);

    Ok((Shortcut::new(Some(mods), code), parts.join("+")))
}

pub fn register_pause_shortcut(app: &AppHandle, spec: &str) -> Result<String, String> {
    let (new_shortcut, canonical) = parse_custom_shortcut(spec)?;
    let gs = app.global_shortcut();

    let mut guard = lock_or_recover(&ACTIVE_PAUSE_SHORTCUT);
    if *guard == Some(new_shortcut) {
        return Ok(canonical);
    }

    let previous = *guard;
    if let Some(old) = previous {
        let _ = gs.unregister(old);
    }

    if let Err(err) = gs.register(new_shortcut) {
        // Restore previous shortcut if the new one failed to register
        if let Some(old) = previous {
            let _ = gs.register(old);
        }
        return Err(format!("Shortcut unavailable: {}", err));
    }

    *guard = Some(new_shortcut);
    Ok(canonical)
}

pub fn handle_shortcut_event(app: &AppHandle, shortcut: &Shortcut, state: ShortcutState) {
    if shortcut.mods.is_empty() && shortcut.key == Code::Escape {
        let held = state == ShortcutState::Pressed;
        for (label, win) in app.webview_windows() {
            if label.starts_with("overlay-") {
                let _ = win.emit(EVENT_ESC_HOLD, held);
            }
        }
        return;
    }

    if state != ShortcutState::Pressed {
        return;
    }

    let app_handle = app.clone();
    let shortcut = *shortcut;
    tauri::async_runtime::spawn(async move {
        let scheduler = match app_handle.try_state::<AppScheduler>() {
            Some(s) => s,
            None => return,
        };

        let is_pause_hotkey = *lock_or_recover(&ACTIVE_PAUSE_SHORTCUT) == Some(shortcut);
        if is_pause_hotkey {
            scheduler.toggle_pause(&app_handle);
            return;
        }

        if DEBUG_HOTKEYS_ENABLED.load(Ordering::Relaxed) && shortcut.mods == debug_modifiers() {
            match shortcut.key {
                Code::Digit1 => scheduler.trigger_blink(&app_handle, true),
                Code::Digit2 => scheduler.trigger_rest_now(&app_handle, BreakKind::Short, true),
                Code::Digit3 => scheduler.trigger_rest_now(&app_handle, BreakKind::Long, true),
                Code::Digit4 => scheduler.trigger_preview(&app_handle, BreakKind::Short, true),
                _ => {}
            }
        }
    });
}

pub fn register_default_shortcuts(app: &AppHandle, pause_spec: &str) {
    if let Err(err) = register_pause_shortcut(app, pause_spec) {
        eprintln!(
            "[LullRest] Failed to register configured pause shortcut '{}': {}",
            pause_spec, err
        );
        let fallback = default_pause_shortcut();
        if fallback != pause_spec {
            let _ = register_pause_shortcut(app, &fallback);
        }
    }
}

/// Dynamically registers or unregisters runtime debug trial shortcuts (Digit1-4).
pub fn set_debug_hotkeys(app: &AppHandle, enable: bool) {
    let mods = debug_modifiers();
    let keys = [Code::Digit1, Code::Digit2, Code::Digit3, Code::Digit4];
    let gs = app.global_shortcut();

    if enable {
        if !DEBUG_HOTKEYS_ENABLED.swap(true, Ordering::SeqCst) {
            for key in keys {
                let shortcut = Shortcut::new(Some(mods), key);
                if let Err(err) = gs.register(shortcut) {
                    eprintln!(
                        "[LullRest] Failed to register debug shortcut {:?}: {}",
                        shortcut, err
                    );
                }
            }
        }
    } else if DEBUG_HOTKEYS_ENABLED.swap(false, Ordering::SeqCst) {
        for key in keys {
            let shortcut = Shortcut::new(Some(mods), key);
            let _ = gs.unregister(shortcut);
        }
    }
}

pub fn set_escape_hotkey(app: &AppHandle, enable: bool) {
    let esc = Shortcut::new(None, Code::Escape);
    let gs = app.global_shortcut();

    if enable {
        if !ESCAPE_REGISTERED.swap(true, Ordering::SeqCst) {
            if let Err(err) = gs.register(esc) {
                ESCAPE_REGISTERED.store(false, Ordering::SeqCst);
                eprintln!(
                    "[LullRest] Could not register temporary Escape hotkey: {}",
                    err
                );
            }
        }
    } else if ESCAPE_REGISTERED.swap(false, Ordering::SeqCst) {
        let _ = gs.unregister(esc);
        for (label, win) in app.webview_windows() {
            if label.starts_with("overlay-") {
                let _ = win.emit(EVENT_ESC_HOLD, false);
            }
        }
    }
}
