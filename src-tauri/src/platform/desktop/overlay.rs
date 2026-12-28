use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
#[cfg(target_os = "macos")]
use tauri::{LogicalPosition, TitleBarStyle};
use tauri::{
    AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize, Rect, WebviewUrl, WebviewWindow,
    WebviewWindowBuilder, Window,
};

use crate::debug::{DebugHub, EVENT_DEBUG_CHANGED};
use crate::scheduler::AppScheduler;
use crate::state::{lock_or_recover, Phase, EVENT_NAVIGATE, EVENT_STATE_CHANGED};

const CAPSULE_LOGICAL_WIDTH: f64 = 380.0;
const CAPSULE_LOGICAL_HEIGHT: f64 = 84.0;
const CAPSULE_BOTTOM_MARGIN_LOGICAL: f64 = 64.0;

const TRAY_MENU_LOGICAL_WIDTH: f64 = 248.0;
const TRAY_MENU_LOGICAL_HEIGHT: f64 = 232.0;

static LAST_TRAY_MENU_OPEN_MS: AtomicU64 = AtomicU64::new(0);
static LAST_TRAY_MENU_BLUR_HIDE_MS: AtomicU64 = AtomicU64::new(0);
static PENDING_MAIN_PAGE: Mutex<Option<String>> = Mutex::new(None);

fn now_millis() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

#[cfg(target_os = "windows")]
mod platform {
    use std::ffi::c_void;
    use std::mem::size_of;
    use tauri::WebviewWindow;
    use windows_sys::Win32::Foundation::HWND;
    use windows_sys::Win32::Graphics::Dwm::{
        DwmSetWindowAttribute, DWMWA_BORDER_COLOR, DWMWA_CAPTION_COLOR,
        DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_DONOTROUND, DWMWCP_ROUND,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetWindowLongPtrW, SetForegroundWindow, SetWindowLongPtrW, SetWindowPos, ShowWindow,
        GWL_EXSTYLE, HWND_TOPMOST, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SWP_SHOWWINDOW,
        SW_SHOWNOACTIVATE, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW,
    };

    const DWMWA_COLOR_NONE: u32 = 0xFFFF_FFFE;

    fn get_hwnd(window: &WebviewWindow) -> Option<HWND> {
        window.hwnd().ok().map(|h| h.0 as HWND)
    }

    /// Rounded corners + explicitly disable Windows 11 accent (blue) border & top caption line.
    pub fn apply_main_window_frame(window: &WebviewWindow) {
        if let Some(hwnd) = get_hwnd(window) {
            unsafe {
                let preference: u32 = DWMWCP_ROUND as u32;
                let _ = DwmSetWindowAttribute(
                    hwnd,
                    DWMWA_WINDOW_CORNER_PREFERENCE as u32,
                    &preference as *const u32 as *const c_void,
                    size_of::<u32>() as u32,
                );
                let no_border: u32 = DWMWA_COLOR_NONE;
                let _ = DwmSetWindowAttribute(
                    hwnd,
                    DWMWA_BORDER_COLOR as u32,
                    &no_border as *const u32 as *const c_void,
                    size_of::<u32>() as u32,
                );
                let neutral_caption: u32 = DWMWA_COLOR_NONE;
                let _ = DwmSetWindowAttribute(
                    hwnd,
                    DWMWA_CAPTION_COLOR as u32,
                    &neutral_caption as *const u32 as *const c_void,
                    size_of::<u32>() as u32,
                );
            }
        }
    }

    /// Tool window style (hidden from Alt+Tab) + rounded corners + no blue accent border.
    pub fn apply_popover_window_frame(window: &WebviewWindow) {
        apply_main_window_frame(window);
        if let Some(hwnd) = get_hwnd(window) {
            unsafe {
                let mut ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32;
                ex |= WS_EX_TOOLWINDOW;
                ex &= !WS_EX_NOACTIVATE;
                SetWindowLongPtrW(hwnd, GWL_EXSTYLE, ex as isize);
            }
        }
    }

    /// Ensure transparent overlay & capsule windows never draw a Windows accent border.
    pub fn apply_transparent_window_frame(window: &WebviewWindow) {
        if let Some(hwnd) = get_hwnd(window) {
            unsafe {
                let no_round: u32 = DWMWCP_DONOTROUND as u32;
                let _ = DwmSetWindowAttribute(
                    hwnd,
                    DWMWA_WINDOW_CORNER_PREFERENCE as u32,
                    &no_round as *const u32 as *const c_void,
                    size_of::<u32>() as u32,
                );
                let no_border: u32 = DWMWA_COLOR_NONE;
                let _ = DwmSetWindowAttribute(
                    hwnd,
                    DWMWA_BORDER_COLOR as u32,
                    &no_border as *const u32 as *const c_void,
                    size_of::<u32>() as u32,
                );
            }
        }
    }

    pub fn set_no_activate(window: &WebviewWindow, enable: bool) {
        if let Some(hwnd) = get_hwnd(window) {
            unsafe {
                let mut ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32;
                ex |= WS_EX_TOOLWINDOW;
                if enable {
                    ex |= WS_EX_NOACTIVATE;
                } else {
                    ex &= !WS_EX_NOACTIVATE;
                }
                SetWindowLongPtrW(hwnd, GWL_EXSTYLE, ex as isize);
            }
        }
    }

    pub fn show_no_activate(window: &WebviewWindow) {
        set_no_activate(window, true);
        if let Some(hwnd) = get_hwnd(window) {
            unsafe {
                ShowWindow(hwnd, SW_SHOWNOACTIVATE);
                SetWindowPos(
                    hwnd,
                    HWND_TOPMOST,
                    0,
                    0,
                    0,
                    0,
                    SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW,
                );
            }
        } else {
            let _ = window.show();
        }
    }

    pub fn show_interactive_topmost(window: &WebviewWindow, focus: bool) {
        set_no_activate(window, false);
        let _ = window.show();
        if let Some(hwnd) = get_hwnd(window) {
            unsafe {
                let flags = if focus {
                    SWP_NOMOVE | SWP_NOSIZE | SWP_SHOWWINDOW
                } else {
                    SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_SHOWWINDOW
                };
                SetWindowPos(hwnd, HWND_TOPMOST, 0, 0, 0, 0, flags);
                if focus {
                    SetForegroundWindow(hwnd);
                }
            }
        }
        if focus {
            let _ = window.set_focus();
        }
    }

    pub fn show_main_window(window: &WebviewWindow) {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[cfg(target_os = "macos")]
mod platform {
    use objc2::MainThreadMarker;
    use objc2_app_kit::{
        NSApplication, NSColor, NSPopUpMenuWindowLevel, NSWindow, NSWindowCollectionBehavior,
    };
    use tauri::WebviewWindow;

    fn with_ns_window<F>(window: &WebviewWindow, f: F)
    where
        F: FnOnce(&NSWindow) + Send + 'static,
    {
        let win = window.clone();
        let _ = window.run_on_main_thread(move || {
            if let Ok(ptr) = win.ns_window() {
                if !ptr.is_null() {
                    let ns_window: &NSWindow = unsafe { &*(ptr as *const NSWindow) };
                    f(ns_window);
                }
            }
        });
    }

    pub fn apply_main_window_frame(_window: &WebviewWindow) {}

    pub fn apply_popover_window_frame(window: &WebviewWindow) {
        with_ns_window(window, |ns_window| {
            ns_window.setOpaque(false);
            ns_window.setBackgroundColor(Some(&NSColor::clearColor()));
            ns_window.setHasShadow(true);
            ns_window.setLevel(NSPopUpMenuWindowLevel);
            ns_window.setCollectionBehavior(
                NSWindowCollectionBehavior::CanJoinAllSpaces
                    | NSWindowCollectionBehavior::Stationary
                    | NSWindowCollectionBehavior::IgnoresCycle
                    | NSWindowCollectionBehavior::FullScreenAuxiliary,
            );
            ns_window.invalidateShadow();
        });
    }

    pub fn apply_transparent_window_frame(_window: &WebviewWindow) {}

    pub fn set_no_activate(_window: &WebviewWindow, _enable: bool) {}

    pub fn show_no_activate(window: &WebviewWindow) {
        let _ = window.show();
    }

    pub fn show_interactive_topmost(window: &WebviewWindow, focus: bool) {
        let _ = window.show();
        with_ns_window(window, move |ns_window| {
            if focus {
                if let Some(mtm) = MainThreadMarker::new() {
                    let app = NSApplication::sharedApplication(mtm);
                    #[allow(deprecated)]
                    app.activateIgnoringOtherApps(true);
                }
                ns_window.makeKeyAndOrderFront(None);
            } else {
                ns_window.orderFrontRegardless();
            }
            ns_window.invalidateShadow();
        });
        if focus {
            let _ = window.set_focus();
        }
    }

    pub fn show_main_window(window: &WebviewWindow) {
        let _ = window.unminimize();
        let _ = window.show();
        with_ns_window(window, |ns_window| {
            if let Some(mtm) = MainThreadMarker::new() {
                let app = NSApplication::sharedApplication(mtm);
                #[allow(deprecated)]
                app.activateIgnoringOtherApps(true);
            }
            ns_window.makeKeyAndOrderFront(None);
        });
        let _ = window.set_focus();
    }
}

#[cfg(not(any(target_os = "windows", target_os = "macos")))]
mod platform {
    use tauri::WebviewWindow;

    pub fn apply_main_window_frame(_window: &WebviewWindow) {}

    pub fn apply_popover_window_frame(_window: &WebviewWindow) {}

    pub fn apply_transparent_window_frame(_window: &WebviewWindow) {}

    pub fn set_no_activate(_window: &WebviewWindow, _enable: bool) {}

    pub fn show_no_activate(window: &WebviewWindow) {
        let _ = window.show();
    }

    pub fn show_interactive_topmost(window: &WebviewWindow, focus: bool) {
        let _ = window.show();
        if focus {
            let _ = window.set_focus();
        }
    }

    pub fn show_main_window(window: &WebviewWindow) {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

pub fn ensure_monitor_windows(app: &AppHandle) -> usize {
    let monitors = match app.available_monitors() {
        Ok(m) if !m.is_empty() => m,
        _ => return 0,
    };

    let count = monitors.len();

    for (idx, monitor) in monitors.iter().enumerate() {
        let pos = monitor.position();
        let size = monitor.size();
        let scale = monitor.scale_factor();

        // 1. Full-monitor transparent dimming overlay
        let overlay_label = format!("overlay-{}", idx);
        let overlay_win = match app.get_webview_window(&overlay_label) {
            Some(existing) => existing,
            None => {
                match WebviewWindowBuilder::new(
                    app,
                    &overlay_label,
                    WebviewUrl::App("overlay.html".into()),
                )
                .title(format!("LullRest Overlay {}", idx + 1))
                .transparent(true)
                .decorations(false)
                .shadow(false)
                .always_on_top(true)
                .skip_taskbar(true)
                .resizable(false)
                .visible(false)
                .focused(false)
                .build()
                {
                    Ok(win) => {
                        let _ = win.set_ignore_cursor_events(true);
                        platform::set_no_activate(&win, true);
                        platform::apply_transparent_window_frame(&win);
                        win
                    }
                    Err(err) => {
                        eprintln!("[LullRest] Failed to create {}: {}", overlay_label, err);
                        continue;
                    }
                }
            }
        };

        let target_pos = PhysicalPosition::new(pos.x, pos.y);
        let target_size = PhysicalSize::new(size.width, size.height);
        if overlay_win.outer_position().ok() != Some(target_pos) {
            let _ = overlay_win.set_position(target_pos);
        }
        if overlay_win.outer_size().ok() != Some(target_size) {
            let _ = overlay_win.set_size(target_size);
        }

        // 2. Standalone non-focus-stealing preview capsule at bottom center
        let capsule_label = format!("capsule-{}", idx);
        let cap_w_phys = (CAPSULE_LOGICAL_WIDTH * scale).round() as u32;
        let cap_h_phys = (CAPSULE_LOGICAL_HEIGHT * scale).round() as u32;
        let margin_phys = (CAPSULE_BOTTOM_MARGIN_LOGICAL * scale).round() as i32;

        let cap_x = pos.x + ((size.width as i32 - cap_w_phys as i32) / 2);
        let cap_y = pos.y + size.height as i32 - cap_h_phys as i32 - margin_phys;

        let capsule_win = match app.get_webview_window(&capsule_label) {
            Some(existing) => existing,
            None => {
                match WebviewWindowBuilder::new(
                    app,
                    &capsule_label,
                    WebviewUrl::App("capsule.html".into()),
                )
                .title(format!("LullRest Capsule {}", idx + 1))
                .transparent(true)
                .decorations(false)
                .shadow(false)
                .always_on_top(true)
                .skip_taskbar(true)
                .resizable(false)
                .visible(false)
                .focused(false)
                .build()
                {
                    Ok(win) => {
                        let _ = win.set_ignore_cursor_events(false);
                        platform::set_no_activate(&win, true);
                        platform::apply_transparent_window_frame(&win);
                        win
                    }
                    Err(err) => {
                        eprintln!("[LullRest] Failed to create {}: {}", capsule_label, err);
                        continue;
                    }
                }
            }
        };

        let target_cap_size = PhysicalSize::new(cap_w_phys, cap_h_phys);
        let target_cap_pos = PhysicalPosition::new(cap_x, cap_y);
        if capsule_win.outer_size().ok() != Some(target_cap_size) {
            let _ = capsule_win.set_size(target_cap_size);
        }
        if capsule_win.outer_position().ok() != Some(target_cap_pos) {
            let _ = capsule_win.set_position(target_cap_pos);
        }
    }

    // Hide any extra stale windows if monitors were disconnected
    let all_windows: Vec<(String, WebviewWindow)> = app.webview_windows().into_iter().collect();
    for (label, win) in all_windows {
        if let Some(rest) = label.strip_prefix("overlay-") {
            if rest.parse::<usize>().map(|i| i >= count).unwrap_or(false) {
                let _ = win.hide();
            }
        } else if let Some(rest) = label.strip_prefix("capsule-") {
            if rest.parse::<usize>().map(|i| i >= count).unwrap_or(false) {
                let _ = win.hide();
            }
        }
    }

    count
}

pub fn ensure_tray_menu_window(app: &AppHandle) -> Option<WebviewWindow> {
    if let Some(existing) = app.get_webview_window("tray-menu") {
        platform::apply_popover_window_frame(&existing);
        return Some(existing);
    }

    let builder = WebviewWindowBuilder::new(app, "tray-menu", WebviewUrl::App("tray-menu.html".into()))
        .title("LullRest Tray Menu")
        .inner_size(TRAY_MENU_LOGICAL_WIDTH, TRAY_MENU_LOGICAL_HEIGHT)
        .decorations(false)
        .shadow(true)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .visible(false)
        .focused(false);

    #[cfg(target_os = "macos")]
    let builder = builder.transparent(true);

    match builder.build() {
        Ok(win) => {
            platform::apply_popover_window_frame(&win);
            Some(win)
        }
        Err(err) => {
            eprintln!("[LullRest] Failed to create tray-menu window: {}", err);
            None
        }
    }
}

pub fn hide_tray_menu(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("tray-menu") {
        let _ = win.hide();
    }
}

pub fn handle_tray_menu_blur(window: &Window) {
    let opened = LAST_TRAY_MENU_OPEN_MS.load(Ordering::SeqCst);
    if now_millis().saturating_sub(opened) > 220 {
        LAST_TRAY_MENU_BLUR_HIDE_MS.store(now_millis(), Ordering::SeqCst);
        let _ = window.hide();
    }
}

pub fn toggle_tray_menu_at(
    app: &AppHandle,
    click_pos: PhysicalPosition<f64>,
    icon_rect: Rect,
) {
    let Some(win) = ensure_tray_menu_window(app) else {
        return;
    };

    if win.is_visible().unwrap_or(false) {
        let _ = win.hide();
        return;
    }

    let blur_hidden_at = LAST_TRAY_MENU_BLUR_HIDE_MS.load(Ordering::SeqCst);
    if now_millis().saturating_sub(blur_hidden_at) < 250 {
        return;
    }

    // Locate monitor containing the click point for DPI-accurate positioning
    let monitors = app.available_monitors().unwrap_or_default();
    let matched_monitor = monitors
        .iter()
        .find(|m| {
            let p = m.position();
            let s = m.size();
            click_pos.x >= p.x as f64
                && click_pos.x <= (p.x + s.width as i32) as f64
                && click_pos.y >= p.y as f64
                && click_pos.y <= (p.y + s.height as i32) as f64
        })
        .or_else(|| monitors.first());

    let (mon_x, mon_y, mon_w, mon_h, scale) = match matched_monitor {
        Some(m) => (
            m.position().x,
            m.position().y,
            m.size().width as i32,
            m.size().height as i32,
            m.scale_factor(),
        ),
        None => (0, 0, 1920, 1080, 1.0),
    };

    let w_phys = (TRAY_MENU_LOGICAL_WIDTH * scale).round() as i32;
    let h_phys = (TRAY_MENU_LOGICAL_HEIGHT * scale).round() as i32;
    let edge_pad = (10.0 * scale).round() as i32;

    let _ = win.set_size(PhysicalSize::new(w_phys as u32, h_phys as u32));
    let (actual_w, actual_h) = win
        .outer_size()
        .map(|s| (s.width as i32, s.height as i32))
        .unwrap_or((w_phys, h_phys));

    let rect_pos = icon_rect.position.to_physical::<f64>(scale);
    let rect_size = icon_rect.size.to_physical::<f64>(scale);
    let has_rect = rect_size.width > 0.5 && rect_size.height > 0.5;

    let anchor_x = if has_rect {
        rect_pos.x + rect_size.width * 0.5
    } else {
        click_pos.x
    };
    let mut x = anchor_x.round() as i32 - (actual_w / 2);

    let in_upper_half = click_pos.y < (mon_y + mon_h / 2) as f64;
    let mut y = if in_upper_half {
        let gap = (6.0 * scale).round() as i32;
        let anchor_bottom = if has_rect {
            rect_pos.y + rect_size.height
        } else {
            click_pos.y
        };
        anchor_bottom.round() as i32 + gap
    } else {
        let gap = (10.0 * scale).round() as i32;
        let anchor_top = if has_rect { rect_pos.y } else { click_pos.y };
        anchor_top.round() as i32 - actual_h - gap
    };

    let min_x = mon_x + edge_pad;
    let max_x = (mon_x + mon_w - actual_w - edge_pad).max(min_x);
    let min_y = mon_y + edge_pad;
    let max_y = (mon_y + mon_h - actual_h - edge_pad).max(min_y);

    x = x.clamp(min_x, max_x);
    y = y.clamp(min_y, max_y);

    let _ = win.set_position(PhysicalPosition::new(x, y));

    hydrate_window_snapshot(app, &win);
    LAST_TRAY_MENU_OPEN_MS.store(now_millis(), Ordering::SeqCst);
    platform::apply_popover_window_frame(&win);
    platform::show_interactive_topmost(&win, true);
}

fn hydrate_window_snapshot(app: &AppHandle, win: &WebviewWindow) {
    if let Some(scheduler) = app.try_state::<AppScheduler>() {
        let snap = scheduler.snapshot();
        let _ = win.emit(EVENT_STATE_CHANGED, &snap);
    }
    if win.label() == "main" {
        if let Some(dbg) = app.try_state::<DebugHub>() {
            let debug_snap = dbg.snapshot();
            let _ = win.emit(EVENT_DEBUG_CHANGED, &debug_snap);
        }
    }
}

fn collect_prefixed_windows(app: &AppHandle, prefix: &str) -> Vec<(usize, WebviewWindow)> {
    let mut list: Vec<(usize, WebviewWindow)> = app
        .webview_windows()
        .into_iter()
        .filter_map(|(label, win)| {
            label
                .strip_prefix(prefix)
                .and_then(|s| s.parse::<usize>().ok())
                .map(|idx| (idx, win))
        })
        .collect();
    list.sort_by_key(|(idx, _)| *idx);
    list
}

/// Shows / hides the per-monitor overlay and capsule windows for the current phase.
/// `postponed` keeps the capsule visible (countdown + "Rest now") while a postponed break is pending.
pub fn sync_windows_for_phase(
    app: &AppHandle,
    phase: &Phase,
    show_capsule: bool,
    postponed: bool,
) {
    let overlays = collect_prefixed_windows(app, "overlay-");
    let capsules = collect_prefixed_windows(app, "capsule-");
    let show_postponed_capsule = show_capsule && postponed;
    let sync_postponed_capsules = |capsules: Vec<(usize, WebviewWindow)>| {
        for (_, win) in capsules {
            if show_postponed_capsule {
                let _ = win.set_ignore_cursor_events(false);
                platform::show_no_activate(&win);
            } else {
                let _ = win.hide();
            }
        }
    };

    match phase {
        Phase::Idle => {
            for (_, win) in overlays {
                let _ = win.set_ignore_cursor_events(true);
                platform::set_no_activate(&win, true);
                let _ = win.hide();
            }
            sync_postponed_capsules(capsules);
        }
        Phase::Blink { .. } => {
            sync_postponed_capsules(capsules);
            for (_, win) in overlays {
                let _ = win.set_ignore_cursor_events(true);
                platform::show_no_activate(&win);
            }
        }
        Phase::Preview { .. } => {
            for (_, win) in overlays {
                let _ = win.set_ignore_cursor_events(true);
                platform::show_no_activate(&win);
            }
            for (_, win) in capsules {
                if show_capsule {
                    let _ = win.set_ignore_cursor_events(false);
                    platform::show_no_activate(&win);
                } else {
                    let _ = win.hide();
                }
            }
        }
        Phase::Resting { .. } => {
            hide_tray_menu(app);
            for (_, win) in capsules {
                let _ = win.hide();
            }
            for (idx, win) in overlays {
                let _ = win.set_ignore_cursor_events(false);
                platform::show_interactive_topmost(&win, idx == 0);
            }
        }
        Phase::Dismissing { .. } => {
            for (_, win) in capsules {
                let _ = win.hide();
            }
            // Immediately make overlays click-through during fade-out so desktop is usable right away
            for (_, win) in overlays {
                let _ = win.set_ignore_cursor_events(true);
                platform::set_no_activate(&win, true);
            }
        }
    }
}

pub fn take_pending_main_page() -> Option<String> {
    lock_or_recover(&PENDING_MAIN_PAGE).take()
}

pub fn open_main_page(app: &AppHandle, page: &str) {
    hide_tray_menu(app);

    if let Some(win) = app.get_webview_window("main") {
        platform::apply_main_window_frame(&win);
        hydrate_window_snapshot(app, &win);
        platform::show_main_window(&win);
        let _ = win.emit(EVENT_NAVIGATE, page);
        return;
    }

    *lock_or_recover(&PENDING_MAIN_PAGE) = Some(page.to_string());

    let builder = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
        .title("轻息 · LullRest")
        .inner_size(740.0, 540.0)
        .resizable(false)
        .maximizable(false)
        .shadow(true)
        .center()
        .visible(false);

    #[cfg(target_os = "macos")]
    let builder = builder
        .decorations(true)
        .title_bar_style(TitleBarStyle::Overlay)
        .hidden_title(true)
        .traffic_light_position(LogicalPosition::new(16.0, 20.0));

    #[cfg(not(target_os = "macos"))]
    let builder = builder.decorations(false);

    match builder.build() {
        Ok(win) => {
            platform::apply_main_window_frame(&win);
            platform::show_main_window(&win);
        }
        Err(err) => {
            eprintln!("[LullRest] Failed to create main window: {}", err);
        }
    }
}
