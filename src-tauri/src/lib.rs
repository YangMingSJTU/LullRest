mod app_update;
mod debug;
mod fsm;
mod platform;
mod scheduler;
mod state;
mod store;
mod system;
mod updater;

use std::sync::atomic::{AtomicBool, Ordering};
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use std::sync::Mutex;
use tauri::{AppHandle, Manager, RunEvent, State};
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use tauri::WindowEvent;
#[cfg(not(any(target_os = "android", target_os = "ios")))]
use tauri_plugin_autostart::{MacosLauncher, ManagerExt};
use tauri_plugin_opener::OpenerExt;

use app_update::{UpdateManager, UpdateStatus};
use debug::{DebugHub, DebugSnapshot};
use scheduler::AppScheduler;
use state::{AppConfig, AppSnapshot, BreakKind, MobilePermissions, PlatformCapabilities};

static BOOTSTRAPPED: AtomicBool = AtomicBool::new(false);

#[tauri::command]
fn get_platform_capabilities() -> PlatformCapabilities {
    platform::capabilities()
}

#[tauri::command]
fn get_mobile_permissions(app: AppHandle) -> MobilePermissions {
    platform::get_permissions(&app)
}

#[tauri::command]
fn request_mobile_permission(app: AppHandle, kind: String) -> Result<(), String> {
    platform::request_permission(&app, kind)
}

#[tauri::command]
fn complete_mobile_onboarding(app: AppHandle, scheduler: State<'_, AppScheduler>) {
    scheduler.complete_onboarding(&app);
}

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
fn postpone_break(app: AppHandle, scheduler: State<'_, AppScheduler>) {
    scheduler.postpone_break(&app);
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
    #[allow(unused_variables)] app: AppHandle,
    #[allow(unused_variables)] scheduler: State<'_, AppScheduler>,
    shortcut: String,
) -> Result<String, String> {
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        scheduler.update_pause_shortcut(&app, shortcut)
    }
    #[cfg(any(target_os = "android", target_os = "ios"))]
    {
        let _ = shortcut;
        Err("Global shortcuts are not supported on mobile".to_string())
    }
}

#[tauri::command]
fn update_config(app: AppHandle, scheduler: State<'_, AppScheduler>, config: AppConfig) {
    scheduler.update_config(&app, config);
}

#[tauri::command]
async fn open_main_page(
    #[allow(unused_variables)] app: AppHandle,
    #[allow(unused_variables)] page: Option<String>,
) -> Result<(), ()> {
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    platform::desktop::overlay::open_main_page(&app, page.as_deref().unwrap_or("home"));
    Ok(())
}

#[tauri::command]
fn take_pending_page() -> Option<String> {
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        platform::desktop::overlay::take_pending_main_page()
    }
    #[cfg(any(target_os = "android", target_os = "ios"))]
    {
        None
    }
}

#[tauri::command]
fn hide_tray_menu(#[allow(unused_variables)] app: AppHandle) {
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    platform::desktop::overlay::hide_tray_menu(&app);
}

#[tauri::command]
fn get_autostart_enabled(#[allow(unused_variables)] app: AppHandle) -> bool {
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        app.autolaunch().is_enabled().unwrap_or(false)
    }
    #[cfg(any(target_os = "android", target_os = "ios"))]
    {
        false
    }
}

#[tauri::command]
fn set_autostart_enabled(
    #[allow(unused_variables)] app: AppHandle,
    enabled: bool,
) -> Result<bool, String> {
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        let autolaunch = app.autolaunch();
        let res = if enabled {
            autolaunch.enable()
        } else {
            autolaunch.disable()
        };
        res.map_err(|e| e.to_string())?;
        Ok(autolaunch.is_enabled().unwrap_or(enabled))
    }
    #[cfg(any(target_os = "android", target_os = "ios"))]
    {
        let _ = enabled;
        Ok(false)
    }
}

#[tauri::command]
fn quit_app(app: AppHandle, scheduler: State<'_, AppScheduler>) {
    scheduler.persist_stats(&app);
    scheduler.persist_runtime_state(&app);
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    {
        platform::desktop::tray::ALLOW_EXIT.store(true, Ordering::SeqCst);
        app.exit(0);
    }
}

#[tauri::command]
fn get_app_version(app: AppHandle) -> String {
    app.package_info().version.to_string()
}

#[tauri::command]
fn open_external_url(app: AppHandle, url: String) -> Result<(), String> {
    if !system::is_allowed_external_url(&url) {
        return Err("URL not allowed".to_string());
    }
    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|e| e.to_string())
}

#[tauri::command]
async fn check_latest_version(app: AppHandle) -> Result<String, String> {
    let current = app.package_info().version.to_string();
    updater::fetch_latest_tag(&current).await
}

#[tauri::command]
fn get_update_status(updates: State<'_, UpdateManager>) -> UpdateStatus {
    updates.status()
}

#[tauri::command]
async fn check_for_update(app: AppHandle) -> Result<UpdateStatus, String> {
    let manager = app.state::<UpdateManager>();
    Ok(manager.check(&app, true).await)
}

#[tauri::command]
async fn download_update(app: AppHandle) -> Result<UpdateStatus, String> {
    #[cfg(desktop)]
    {
        let manager = app.state::<UpdateManager>();
        manager.download(&app).await
    }
    #[cfg(mobile)]
    {
        let _ = app;
        Err("In-app download is not supported on mobile".to_string())
    }
}

#[tauri::command]
fn install_update(app: AppHandle) -> Result<(), String> {
    #[cfg(desktop)]
    {
        let manager = app.state::<UpdateManager>();
        manager.install(&app)
    }
    #[cfg(mobile)]
    {
        let _ = app;
        Err("In-app install is not supported on mobile".to_string())
    }
}

#[tauri::command]
fn dismiss_update_notice(app: AppHandle, updates: State<'_, UpdateManager>) -> UpdateStatus {
    updates.dismiss_notice(&app)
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
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    platform::desktop::shortcuts::set_debug_hotkeys(&app, enabled);

    let mut snap = debug.set_enabled(enabled);
    if enabled {
        let sensors = platform::poll_sensors(&app, true);
        debug.record_sensors(
            &app,
            sensors.idle_sec,
            sensors.fullscreen_now || sensors.system_dnd,
            sensors.screen_locked,
            sensors.foreground_class,
            sensors.foreground_title,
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
    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    let single_instance_slot = {
        let Some(single_instance) = system::acquire_single_instance() else {
            return;
        };
        Mutex::new(Some(single_instance))
    };

    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_lullrest_mobile::init());

    #[cfg(not(any(target_os = "android", target_os = "ios")))]
    let builder = builder
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec!["--autostart"]),
        ))
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(|app, shortcut, event| {
                    platform::desktop::shortcuts::handle_shortcut_event(
                        app,
                        shortcut,
                        event.state(),
                    );
                })
                .build(),
        )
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
                if window.label() == "tray-menu" {
                    platform::desktop::overlay::handle_tray_menu_blur(window);
                }
            }
            _ => {}
        });

    let app = builder
        .setup(|app| {
            // Keep setup strictly non-blocking: load persisted config & today's stats only.
            let handle = app.handle();
            let config = store::load_config(handle);
            let stats = store::load_today_stats(handle);
            #[cfg(any(target_os = "android", target_os = "ios"))]
            let runtime_state = store::load_runtime_state(handle);
            #[cfg(not(any(target_os = "android", target_os = "ios")))]
            let runtime_state = None;

            let scheduler = AppScheduler::new_with_data(config, stats, runtime_state, 1);
            app.manage(scheduler);
            app.manage(DebugHub::new());
            app.manage(UpdateManager::new(handle));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_platform_capabilities,
            get_mobile_permissions,
            request_mobile_permission,
            complete_mobile_onboarding,
            get_snapshot,
            trigger_blink,
            trigger_preview,
            trigger_rest_now,
            skip_rest,
            extend_rest,
            postpone_break,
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
            check_latest_version,
            get_update_status,
            check_for_update,
            download_update,
            install_update,
            dismiss_update_notice,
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
                #[cfg(not(any(target_os = "android", target_os = "ios")))]
                {
                    if let Some(guard) = state::lock_or_recover(&single_instance_slot).take() {
                        let wake_handle = app_handle.clone();
                        guard.spawn_wake_listener(move || {
                            platform::desktop::overlay::open_main_page(&wake_handle, "home");
                        });
                    }

                    let handle = app_handle.clone();
                    tauri::async_runtime::spawn(async move {
                        let launched_via_autostart =
                            std::env::args().any(|arg| arg == "--autostart");
                        if !launched_via_autostart {
                            platform::desktop::overlay::open_main_page(&handle, "home");
                        }

                        let scheduler = handle.state::<AppScheduler>().inner().clone();
                        let initial_snap = scheduler.snapshot();

                        if let Err(err) = platform::desktop::tray::setup_tray(&handle, &initial_snap)
                        {
                            eprintln!("[LullRest] Failed to setup system tray: {}", err);
                        }

                        platform::desktop::shortcuts::register_default_shortcuts(
                            &handle,
                            &initial_snap.config.pause_shortcut,
                        );
                        platform::desktop::overlay::ensure_tray_menu_window(&handle);

                        let monitor_count =
                            platform::desktop::overlay::ensure_monitor_windows(&handle);
                        println!(
                            "[LullRest] Multi-monitor overlays initialized ({} monitors).",
                            monitor_count
                        );
                        scheduler.set_monitor_count(&handle, monitor_count);
                        scheduler.start_ticker(handle.clone());
                        app_update::start_background_checks(handle.clone());
                    });
                }

                #[cfg(any(target_os = "android", target_os = "ios"))]
                {
                    let handle = app_handle.clone();
                    tauri::async_runtime::spawn(async move {
                        platform::bootstrap_mobile(&handle);
                        let scheduler = handle.state::<AppScheduler>().inner().clone();
                        scheduler.start_ticker(handle.clone());
                        app_update::start_background_checks(handle.clone());
                    });
                }
            }
        }
        #[cfg(not(any(target_os = "android", target_os = "ios")))]
        RunEvent::ExitRequested { api, .. } => {
            if !platform::desktop::tray::ALLOW_EXIT.load(Ordering::SeqCst) {
                api.prevent_exit();
            }
        }
        #[cfg(target_os = "macos")]
        RunEvent::Reopen {
            has_visible_windows,
            ..
        } => {
            if !has_visible_windows {
                platform::desktop::overlay::open_main_page(app_handle, "home");
            }
        }
        _ => {}
    });
}
