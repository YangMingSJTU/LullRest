pub mod live_capsule;

use std::sync::atomic::{AtomicBool, Ordering};
use tauri::ipc::{Channel, InvokeResponseBody};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_lullrest_mobile::{LullRestMobileExt, NativeMobileEvent};

use crate::fsm::TransitionEffects;
use crate::platform::SensorReading;
use crate::scheduler::AppScheduler;
use crate::state::{
    AppSnapshot, MobilePermissions, Phase, PlatformCapabilities, EVENT_PERMISSIONS_CHANGED,
    EVENT_STATE_CHANGED, EVENT_STATE_TRANSITION,
};

static APP_IN_FOREGROUND: AtomicBool = AtomicBool::new(true);
static BREAK_NOTIF_ACTIVE: AtomicBool = AtomicBool::new(false);

pub fn capabilities() -> PlatformCapabilities {
    let platform = if cfg!(target_os = "android") {
        "android"
    } else {
        "ios"
    };

    PlatformCapabilities {
        platform: platform.to_string(),
        is_mobile: true,
        supports_window_controls: false,
        supports_multi_window: false,
        supports_global_shortcuts: false,
        supports_autostart: false,
        supports_fullscreen_dnd: false,
        supports_system_dnd: true,
        supports_system_overlay: cfg!(target_os = "android"),
        supports_live_capsule: true,
    }
}

pub fn bootstrap_mobile(app: &AppHandle) {
    let handle = app.clone();
    let channel = Channel::new(move |body: InvokeResponseBody| {
        if let InvokeResponseBody::Json(raw) = body {
            if let Ok(event) = serde_json::from_str::<NativeMobileEvent>(&raw) {
                let app_for_task = handle.clone();
                tauri::async_runtime::spawn(async move {
                    handle_native_event(&app_for_task, event);
                });
            }
        }
        Ok(())
    });

    if let Err(err) = app.lullrest_mobile().register_event_channel(channel) {
        eprintln!("[LullRest][Mobile] Failed to register event channel: {}", err);
    }

    if let Some(scheduler) = app.try_state::<AppScheduler>() {
        let snap = scheduler.snapshot();
        refresh_status_surface(app, &snap);
    }
}

fn handle_native_event(app: &AppHandle, event: NativeMobileEvent) {
    let Some(scheduler) = app.try_state::<AppScheduler>() else {
        return;
    };

    match event {
        NativeMobileEvent::ScreenOff => {
            BREAK_NOTIF_ACTIVE.store(false, Ordering::SeqCst);
            let _ = app.lullrest_mobile().cancel_break_notification();
            scheduler.dispatch(
                app,
                crate::fsm::StateEvent::Tick {
                    today: crate::system::local_date_key(),
                    idle_sec: 0,
                    fullscreen_now: false,
                    screen_locked: true,
                    system_dnd: false,
                },
            );
            scheduler.persist_runtime_state(app);
        }
        NativeMobileEvent::ScreenOn { screen_off_sec } => {
            scheduler.reconcile_elapsed(app, screen_off_sec, screen_off_sec);
        }
        NativeMobileEvent::AppPaused => {
            APP_IN_FOREGROUND.store(false, Ordering::SeqCst);
            scheduler.persist_runtime_state(app);
            let snap = scheduler.snapshot();
            if !matches!(snap.phase, Phase::Idle) {
                let overlay_payload = live_capsule::build_system_overlay_payload(&snap);
                let _ = app.lullrest_mobile().sync_system_overlay(overlay_payload);
            }
        }
        NativeMobileEvent::AppResumed {
            wall_elapsed_sec,
            screen_off_sec,
        } => {
            APP_IN_FOREGROUND.store(true, Ordering::SeqCst);
            BREAK_NOTIF_ACTIVE.store(false, Ordering::SeqCst);
            let _ = app.lullrest_mobile().cancel_break_notification();
            let mut off_payload = live_capsule::build_system_overlay_payload(&scheduler.snapshot());
            off_payload.enabled = false;
            let _ = app.lullrest_mobile().sync_system_overlay(off_payload);
            scheduler.reconcile_elapsed(app, wall_elapsed_sec, screen_off_sec);
            if let Some(win) = app.get_webview_window("main") {
                let snap = scheduler.snapshot();
                let _ = win.emit(EVENT_STATE_CHANGED, &snap);
            }
        }
        NativeMobileEvent::TogglePause => {
            scheduler.toggle_pause(app);
        }
        NativeMobileEvent::TriggerRestNow => {
            let snap = scheduler.snapshot();
            scheduler.trigger_rest_now(app, snap.next_break_kind, false);
        }
        NativeMobileEvent::PreviewRestNow => {
            let snap = scheduler.snapshot();
            if let Phase::Preview { kind, trial, .. } = snap.phase {
                scheduler.trigger_rest_now(app, kind, trial);
            }
        }
        NativeMobileEvent::ExtendRest { extra_sec } => {
            scheduler.extend_rest(app, extra_sec);
        }
        NativeMobileEvent::SkipRest => {
            BREAK_NOTIF_ACTIVE.store(false, Ordering::SeqCst);
            let _ = app.lullrest_mobile().cancel_break_notification();
            scheduler.skip_rest(app, false);
        }
        NativeMobileEvent::PostponeBreak => {
            scheduler.postpone_break(app);
        }
        NativeMobileEvent::PermissionsChanged => {
            let snap = scheduler.snapshot();
            emit_snapshot(app, &snap, true);
            if let Some(win) = app.get_webview_window("main") {
                let _ = win.emit(EVENT_PERMISSIONS_CHANGED, ());
            }
        }
    }
}

pub fn ensure_monitors(_app: &AppHandle) -> usize {
    1
}

pub fn apply_effects(app: &AppHandle, fx: &TransitionEffects, snap: &AppSnapshot) {
    let mobile = app.lullrest_mobile();
    let in_foreground = APP_IN_FOREGROUND.load(Ordering::SeqCst);

    if fx.sync_windows || !matches!(snap.phase, Phase::Idle) {
        let mut overlay_payload = live_capsule::build_system_overlay_payload(snap);
        // Prevent double-overlay collision: WebView OverlayStage renders when app is in foreground;
        // native TYPE_APPLICATION_OVERLAY takes over only while user is in other apps.
        if in_foreground {
            overlay_payload.enabled = false;
        }
        let _ = mobile.sync_system_overlay(overlay_payload);
    }

    if let Some(kind) = fx.notify_break {
        let perms = mobile.get_permissions().unwrap_or_default();
        let overlay_showing = snap.config.mobile_overlay_enabled && perms.overlay_granted;
        if !overlay_showing && !in_foreground {
            let payload = live_capsule::build_break_notification_payload(snap, kind);
            let _ = mobile.send_break_notification(payload);
            BREAK_NOTIF_ACTIVE.store(true, Ordering::SeqCst);
        }
    } else if !matches!(snap.phase, Phase::Resting { .. })
        && BREAK_NOTIF_ACTIVE.swap(false, Ordering::SeqCst)
    {
        let _ = mobile.cancel_break_notification();
    }

    if cfg!(target_os = "ios") && (fx.transition.is_some() || fx.persist_config) {
        if let Some(scheduler) = app.try_state::<AppScheduler>() {
            let upcoming = scheduler.upcoming_reminders(8);
            let payloads = live_capsule::build_scheduled_reminders(
                &snap.config.language,
                snap.config.sound_enabled,
                &upcoming,
            );
            let _ = mobile.schedule_upcoming_reminders(payloads);
        }
    }
}

pub fn emit_snapshot(app: &AppHandle, snap: &AppSnapshot, _force_aux: bool) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.emit(EVENT_STATE_CHANGED, snap);
    }
}

pub fn emit_transition(app: &AppHandle, tr: &crate::state::StateTransition) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.emit(EVENT_STATE_TRANSITION, tr);
    }
}

pub fn refresh_status_surface(app: &AppHandle, snap: &AppSnapshot) {
    if !snap.config.onboarding_completed {
        return;
    }
    let payload = live_capsule::build_live_capsule_payload(snap);
    let _ = app.lullrest_mobile().sync_live_capsule(payload);
}

pub fn poll_sensors(app: &AppHandle, _include_fg: bool) -> SensorReading {
    let sensors = app
        .lullrest_mobile()
        .poll_sensors()
        .unwrap_or_default();

    SensorReading {
        idle_sec: 0,
        fullscreen_now: false,
        screen_locked: sensors.screen_locked,
        system_dnd: sensors.system_dnd || sensors.in_call,
        foreground_class: String::new(),
        foreground_title: String::new(),
    }
}

pub fn get_permissions(app: &AppHandle) -> MobilePermissions {
    let raw = app
        .lullrest_mobile()
        .get_permissions()
        .unwrap_or_default();
    MobilePermissions {
        notifications_granted: raw.notifications_granted,
        overlay_granted: raw.overlay_granted,
        battery_optimization_ignored: raw.battery_optimization_ignored,
        sdk_int: raw.sdk_int,
        is_tablet: raw.is_tablet,
        supports_live_capsule: raw.supports_live_capsule,
        safe_top_px: raw.safe_top_px,
        safe_bottom_px: raw.safe_bottom_px,
        safe_left_px: raw.safe_left_px,
        safe_right_px: raw.safe_right_px,
        manufacturer: raw.manufacturer,
    }
}

pub fn request_permission(app: &AppHandle, kind: String) -> Result<(), String> {
    app.lullrest_mobile()
        .request_permission(kind)
        .map_err(|e| e.to_string())
}
