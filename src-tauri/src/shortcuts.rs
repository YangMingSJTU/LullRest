use std::sync::atomic::{AtomicBool, Ordering};
use tauri::{AppHandle, Manager};
use tauri_plugin_global_shortcut::{Code, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

use crate::scheduler::AppScheduler;
use crate::state::BreakKind;

static ESCAPE_REGISTERED: AtomicBool = AtomicBool::new(false);

fn primary_modifiers() -> Modifiers {
    #[cfg(target_os = "macos")]
    {
        Modifiers::SUPER | Modifiers::ALT | Modifiers::SHIFT
    }
    #[cfg(not(target_os = "macos"))]
    {
        Modifiers::CONTROL | Modifiers::ALT | Modifiers::SHIFT
    }
}

pub fn handle_shortcut_event(app: &AppHandle, shortcut: &Shortcut, state: ShortcutState) {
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

        if shortcut.mods.is_empty() && shortcut.key == Code::Escape {
            scheduler.skip_rest(&app_handle, false);
            return;
        }

        if shortcut.mods == primary_modifiers() {
            match shortcut.key {
                Code::Digit1 => scheduler.trigger_blink(&app_handle),
                Code::Digit2 => scheduler.trigger_rest_now(&app_handle, BreakKind::Short),
                Code::Digit3 => scheduler.trigger_rest_now(&app_handle, BreakKind::Long),
                Code::Digit4 => scheduler.trigger_preview(&app_handle, BreakKind::Short),
                Code::KeyS => scheduler.snooze(&app_handle),
                Code::KeyP => scheduler.toggle_pause(&app_handle),
                _ => {}
            }
        }
    });
}

pub fn register_default_shortcuts(app: &AppHandle) {
    let mods = primary_modifiers();
    let keys = [
        Code::Digit1,
        Code::Digit2,
        Code::Digit3,
        Code::Digit4,
        Code::KeyS,
        Code::KeyP,
    ];

    let gs = app.global_shortcut();
    for key in keys {
        let shortcut = Shortcut::new(Some(mods), key);
        if let Err(err) = gs.register(shortcut) {
            eprintln!("[LullRest] Failed to register shortcut {:?}: {}", shortcut, err);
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
                eprintln!("[LullRest] Could not register temporary Escape hotkey: {}", err);
            }
        }
    } else if ESCAPE_REGISTERED.swap(false, Ordering::SeqCst) {
        let _ = gs.unregister(esc);
    }
}
