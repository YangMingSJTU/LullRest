mod debug;
mod fsm;
mod overlay;
mod scheduler;
mod shortcuts;
mod state;
mod store;
mod system;
mod tray;

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;
use tauri::{AppHandle, Manager, RunEvent, State, WindowEvent};
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};

use debug::{DebugHub, DebugSnapshot};
use scheduler::AppScheduler;
use state::{lock_or_recover, AppConfig, AppSnapshot, BreakKind};

static BOOTSTRAPPED: AtomicBool = AtomicBool::new(false);

#[tauri::command]
fn get_snapshot(scheduler: State<'_, AppScheduler>) -> AppSnapshot {
    scheduler.snapshot()
}

#[tauri::command]
async fn trigger_blink(
    app: AppHandle,
    scheduler: State<'_, AppScheduler>,
    trial: Option<bool>,
) -> Result<(), ()> {
    scheduler.trigger_blink(&app, trial.unwrap_or(false));
    Ok(())
}

#[tauri::command]
async fn trigger_preview(
    app: AppHandle,
    scheduler: State<'_, AppScheduler>,
    kind: BreakKind,
    trial: Option<bool>,
) -> Result<(), ()> {
    scheduler.trigger_preview(&app, kind, trial.unwrap_or(false));
    Ok(())
}

#[tauri::command]
async fn trigger_rest_now(
    app: AppHandle,
    scheduler: State<'_, AppScheduler>,
    kind: BreakKind,
    trial: Option<bool>,
) -> Result<(), ()> {
    scheduler.trigger_rest_now(&app, kind, trial.unwrap_or(false));
    Ok(())
}

#[tauri::command]
fn skip_rest(app: AppHandle, scheduler: State<'_, AppScheduler>, force: Option<bool>) {
    scheduler.skip_rest(&app, force.unwrap_or(false));
}

#[tauri::command]
fn extend_rest(app: AppHandle, scheduler: State<'_, AppScheduler>, extra_sec: u32) {
    scheduler.extend_rest(&app, extra_sec);
}

#[tauri::command]
fn toggle_pause(app: AppHandle, scheduler: State<'_, AppScheduler>) {
    scheduler.toggle_pause(&app);
}

#[tauri::command]
fn resume_timer(app: AppHandle, scheduler: State<'_, AppScheduler>) {
    scheduler.resume(&app);
}

#[tauri::command]
fn reset_timer(app: AppHandle, scheduler: State<'_, AppScheduler>) {
    scheduler.reset_timer(&app);
}

#[tauri::command]
fn update_pause_shortcut(
    app: AppHandle,
    scheduler: State<'_, AppScheduler>,
    shortcut: String,
) -> Result<String, String> {
    scheduler.update_pause_shortcut(&app, shortcut)
}

#[tauri::command]
fn update_config(app: AppHandle, scheduler: State<'_, AppScheduler>, config: AppConfig) {
    scheduler.update_config(&app, config);
}

#[tauri::command]
async fn open_main_page(app: AppHandle, page: Option<String>) -> Result<(), ()> {
    overlay::open_main_page(&app, page.as_deref().unwrap_or("home"));
    Ok(())
}

#[tauri::command]
fn take_pending_page() -> Option<String> {
    overlay::take_pending_main_page()
}

#[tauri::command]
fn hide_tray_menu(app: AppHandle) {
    overlay::hide_tray_menu(&app);
}

#[tauri::command]
fn get_autostart_enabled(app: AppHandle) -> bool {
    app.autolaunch().is_enabled().unwrap_or(false)
}

#[tauri::command]
fn set_autostart_enabled(app: AppHandle, enabled: bool) -> Result<bool, String> {
    let autolaunch = app.autolaunch();
    let res = if enabled {
        autolaunch.enable()
    } else {
        autolaunch.disable()
    };
    res.map_err(|e| e.to_string())?;
    Ok(autolaunch.is_enabled().unwrap_or(enabled))
}

#[tauri::command]
fn quit_app(app: AppHandle, scheduler: State<'_, AppScheduler>) {
    scheduler.persist_stats(&app);
    tray::ALLOW_EXIT.store(true, Ordering::SeqCst);
    app.exit(0);
}

#[tauri::command]
fn get_app_version(app: AppHandle) -> String {
    app.package_info().version.to_string()
}

#[tauri::command]
fn open_external_url(url: String) -> Result<(), String> {
    system::open_external_url(&url)
}

#[tauri::command]
fn get_debug_snapshot(debug: State<'_, DebugHub>) -> DebugSnapshot {
    debug.snapshot()
}

#[tauri::command]
fn set_debug_mode(
    app: AppHandle,
    debug: State<'_, DebugHub>,
    enabled: bool,
) -> DebugSnapshot {
    shortcuts::set_debug_hotkeys(&app, enabled);
    let mut snap = debug.set_enabled(enabled);
    if enabled {
        let idle_sec = system::idle_seconds();
        let fullscreen_now = system::is_fullscreen_or_dnd_active();
        let screen_locked = system::is_screen_locked();
        let (fg_class, fg_title) = system::foreground_window_info();
        debug.record_sensors(
            &app,
            idle_sec,
            fullscreen_now,
            screen_locked,
            fg_class,
            fg_title,
        );
        snap = debug.snapshot();
    }
    DebugHub::emit_to_main(&app, &snap);
    snap
}

#[tauri::command]
fn debug_clear_logs(app: AppHandle, debug: State<'_, DebugHub>) -> DebugSnapshot {
    let snap = debug.clear_logs();
    DebugHub::emit_to_main(&app, &snap);
    snap
}

#[tauri::command]
fn debug_fast_forward(
    app: AppHandle,
    debug: State<'_, DebugHub>,
    scheduler: State<'_, AppScheduler>,
    break_sec: Option<u32>,
    blink_sec: Option<u32>,
) -> Result<(), String> {
    if !debug.is_enabled() {
        return Err("Debug mode is not enabled".to_string());
    }
    scheduler.fast_forward(&app, break_sec, blink_sec);
    Ok(())
}

#[tauri::command]
fn debug_open_data_dir(app: AppHandle, debug: State<'_, DebugHub>) -> Result<(), String> {
    if !debug.is_enabled() {
        return Err("Debug mode is not enabled".to_string());
    }
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    system::open_directory(&dir)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let Some(single_instance) = system::acquire_single_instance() else {
        return;
    };
    let single_instance_slot = Mutex::new(Some(single_instance));

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec!["--autostart"]),
        ))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    shortcuts::handle_shortcut_event(app, shortcut, event.state());
                })
                .build(),
        )
        .setup(|app| {
            // Keep setup strictly non-blocking: load persisted config & today's stats only.
            let handle = app.handle();
            let config = store::load_config(handle);
            let stats = store::load_today_stats(handle);
            let scheduler = AppScheduler::new_with_data(config, stats, 1);
            app.manage(scheduler);
            app.manage(DebugHub::new());
            Ok(())
        })
        .on_window_event(|window, event| match event {
            WindowEvent::CloseRequested { api, .. } => {
                // Main window destroys itself to free WebView memory; auxiliary windows hide.
                let label = window.label();
                if label == "tray-menu"
                    || label.starts_with("overlay-")
                    || label.starts_with("capsule-")
                {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
            WindowEvent::Focused(false) => {
                if window.label() == "tray-menu" && overlay::should_hide_tray_menu_on_blur() {
                    let _ = window.hide();
                }
            }
            _ => {}
        })
        .invoke_handler(tauri::generate_handler![
            get_snapshot,
            trigger_blink,
            trigger_preview,
            trigger_rest_now,
            skip_rest,
            extend_rest,
            toggle_pause,
            resume_timer,
            reset_timer,
            update_pause_shortcut,
            update_config,
            open_main_page,
            take_pending_page,
            hide_tray_menu,
            get_autostart_enabled,
            set_autostart_enabled,
            get_app_version,
            open_external_url,
            get_debug_snapshot,
            set_debug_mode,
            debug_clear_logs,
            debug_fast_forward,
            debug_open_data_dir,
            quit_app,
        ])
        .build(tauri::generate_context!())
        .expect("error while building LullRest application");

    app.run(move |app_handle, event| match event {
        RunEvent::Ready => {
            if !BOOTSTRAPPED.swap(true, Ordering::SeqCst) {
                if let Some(guard) = lock_or_recover(&single_instance_slot).take() {
                    let wake_handle = app_handle.clone();
                    guard.spawn_wake_listener(move || {
                        overlay::open_main_page(&wake_handle, "home");
                    });
                }

                let handle = app_handle.clone();
                tauri::async_runtime::spawn(async move {
                    let launched_via_autostart = std::env::args().any(|arg| arg == "--autostart");
                    if launched_via_autostart {
                        // Destroy main window on boot autostart to minimize background memory usage
                        if let Some(win) = handle.get_webview_window("main") {
                            let _ = win.destroy();
                        }
                    } else {
                        overlay::style_main_window(&handle);
                        if let Some(win) = handle.get_webview_window("main") {
                            let _ = win.show();
                            let _ = win.set_focus();
                        }
                    }

                    let scheduler = handle.state::<AppScheduler>().inner().clone();
                    let initial_snap = scheduler.snapshot();

                    if let Err(err) = tray::setup_tray(&handle, &initial_snap) {
                        eprintln!("[LullRest] Failed to setup system tray: {}", err);
                    }

                    shortcuts::register_default_shortcuts(
                        &handle,
                        &initial_snap.config.pause_shortcut,
                    );
                    overlay::ensure_tray_menu_window(&handle);

                    let monitor_count = overlay::ensure_monitor_windows(&handle);
                    println!(
                        "[LullRest] Multi-monitor overlays initialized ({} monitors).",
                        monitor_count
                    );
                    scheduler.set_monitor_count(&handle, monitor_count);
                    scheduler.start_ticker(handle.clone());
                });
            }
        }
        RunEvent::ExitRequested { api, .. } => {
            if !tray::ALLOW_EXIT.load(Ordering::SeqCst) {
                api.prevent_exit();
            }
        }
        _ => {}
    });
}
