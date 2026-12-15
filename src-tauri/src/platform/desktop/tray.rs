use std::f32::consts::PI;
use std::sync::atomic::AtomicBool;
use std::sync::Mutex;
use tauri::image::Image;
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager};

use super::overlay;
use crate::state::{lock_or_recover, AppSnapshot, BreakKind, GlobalStatus, Phase};

pub static ALLOW_EXIT: AtomicBool = AtomicBool::new(false);

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum TrayIconKey {
    Active(u8), // 0..=20 progress steps (remaining fraction)
    Paused,
    Preview,
    Resting,
}

pub struct TrayHandles {
    last_icon_key: Mutex<Option<TrayIconKey>>,
}

fn format_mm_ss(sec: u32) -> String {
    let m = sec / 60;
    let s = sec % 60;
    format!("{:02}:{:02}", m, s)
}

fn is_english(snap: &AppSnapshot) -> bool {
    snap.config.language == "en"
}

fn build_tooltip(snap: &AppSnapshot) -> String {
    let en = is_english(snap);
    let prefix = if en { "LullRest" } else { "轻息 · LullRest" };

    let status_text = match snap.status {
        GlobalStatus::Paused => {
            if en {
                "Paused".to_string()
            } else {
                "已暂停".to_string()
            }
        }
        GlobalStatus::FullscreenDnd => {
            if en {
                "Fullscreen DND".to_string()
            } else {
                "全屏免打扰".to_string()
            }
        }
        GlobalStatus::SystemDnd => {
            if en {
                "Do Not Disturb".to_string()
            } else {
                "系统勿扰".to_string()
            }
        }
        GlobalStatus::IdlePaused => {
            if en {
                "Idle Paused · Timer Reset".to_string()
            } else {
                "离开暂停 · 已重置".to_string()
            }
        }
        GlobalStatus::Preview => {
            if let Phase::Preview {
                kind,
                remaining_sec,
                ..
            } = snap.phase
            {
                let label = match (en, kind) {
                    (true, BreakKind::Short) => "Eye break soon",
                    (true, BreakKind::Long) => "Long break soon",
                    (false, BreakKind::Short) => "护眼短休预告",
                    (false, BreakKind::Long) => "久坐长休预告",
                };
                format!("{} · {}s", label, remaining_sec)
            } else {
                String::new()
            }
        }
        GlobalStatus::Resting => {
            if let Phase::Resting {
                kind,
                remaining_sec,
                ..
            } = snap.phase
            {
                let label = match (en, kind) {
                    (true, BreakKind::Short) => "Eye break active",
                    (true, BreakKind::Long) => "Long break active",
                    (false, BreakKind::Short) => "护眼短休中",
                    (false, BreakKind::Long) => "久坐长休中",
                };
                format!("{} · {}", label, format_mm_ss(remaining_sec))
            } else {
                String::new()
            }
        }
        GlobalStatus::Active => {
            let label = match (en, snap.next_break_kind) {
                (true, BreakKind::Short) => "Eye Break",
                (true, BreakKind::Long) => "Long Break",
                (false, BreakKind::Short) => "护眼短休",
                (false, BreakKind::Long) => "久坐长休",
            };
            format!("{} · {}", label, format_mm_ss(snap.next_break_sec))
        }
    };

    if status_text.is_empty() {
        prefix.to_string()
    } else {
        format!("{} — {}", prefix, status_text)
    }
}

fn compute_icon_key(snap: &AppSnapshot) -> TrayIconKey {
    match snap.status {
        GlobalStatus::Paused
        | GlobalStatus::FullscreenDnd
        | GlobalStatus::SystemDnd
        | GlobalStatus::IdlePaused => {
            TrayIconKey::Paused
        }
        GlobalStatus::Preview => TrayIconKey::Preview,
        GlobalStatus::Resting => TrayIconKey::Resting,
        GlobalStatus::Active => {
            let total = (snap.config.short_break_interval_min.max(1) * 60) as f32;
            let rem = (snap.next_break_sec as f32).clamp(0.0, total);
            let frac = rem / total;
            let step = (frac * 20.0).round().clamp(0.0, 20.0) as u8;
            TrayIconKey::Active(step)
        }
    }
}

fn smoothstep(edge0: f32, edge1: f32, x: f32) -> f32 {
    let t = ((x - edge0) / (edge1 - edge0)).clamp(0.0, 1.0);
    t * t * (3.0 - 2.0 * t)
}

/// Renders a crisp 32x32 RGBA tray icon that reads clearly on both dark and light taskbars.
fn render_tray_icon(key: TrayIconKey) -> Image<'static> {
    const SIZE: usize = 32;
    let mut rgba = vec![0u8; SIZE * SIZE * 4];
    let center = (SIZE as f32 - 1.0) * 0.5;

    for y in 0..SIZE {
        for x in 0..SIZE {
            let px = x as f32 - center;
            let py = y as f32 - center;
            let dist = (px * px + py * py).sqrt();

            let bg_alpha = (1.0 - smoothstep(13.8, 15.2, dist)) * 0.86;
            let mut r = 24.0f32;
            let mut g = 26.0f32;
            let mut b = 32.0f32;
            let mut a = bg_alpha;

            let mut blend = |fr: f32, fg: f32, fb: f32, fa: f32| {
                if fa <= 0.001 {
                    return;
                }
                let out_a = fa + a * (1.0 - fa);
                if out_a > 0.001 {
                    r = (fr * fa + r * a * (1.0 - fa)) / out_a;
                    g = (fg * fa + g * a * (1.0 - fa)) / out_a;
                    b = (fb * fa + b * a * (1.0 - fa)) / out_a;
                    a = out_a;
                }
            };

            let ring_dist = (dist - 10.4).abs();
            let ring_mask = 1.0 - smoothstep(1.15, 2.05, ring_dist);

            match key {
                TrayIconKey::Active(step) => {
                    blend(140.0, 148.0, 162.0, ring_mask * 0.35);

                    let mut angle = px.atan2(-py);
                    if angle < 0.0 {
                        angle += 2.0 * PI;
                    }
                    let frac = (step as f32) / 20.0;
                    let sweep = frac * 2.0 * PI;
                    if sweep > 0.01 && angle <= sweep {
                        blend(244.0, 246.0, 250.0, ring_mask * 0.98);
                    }

                    let dot = 1.0 - smoothstep(2.4, 3.3, dist);
                    blend(216.0, 224.0, 236.0, dot * 0.85);
                }
                TrayIconKey::Paused => {
                    blend(156.0, 162.0, 174.0, ring_mask * 0.42);

                    let in_y = py.abs() <= 4.4;
                    let left_bar = (px + 2.5).abs() <= 1.25 && in_y;
                    let right_bar = (px - 2.5).abs() <= 1.25 && in_y;
                    if left_bar || right_bar {
                        blend(245.0, 198.0, 112.0, 0.96);
                    }
                }
                TrayIconKey::Preview => {
                    blend(246.0, 236.0, 212.0, ring_mask * 0.96);
                    let dot = 1.0 - smoothstep(3.2, 4.1, dist);
                    blend(246.0, 236.0, 212.0, dot * 0.9);
                }
                TrayIconKey::Resting => {
                    blend(178.0, 228.0, 206.0, ring_mask * 0.98);
                    let dot = 1.0 - smoothstep(4.2, 5.2, dist);
                    blend(178.0, 228.0, 206.0, dot * 0.85);
                }
            }

            let idx = (y * SIZE + x) * 4;
            rgba[idx] = r.round().clamp(0.0, 255.0) as u8;
            rgba[idx + 1] = g.round().clamp(0.0, 255.0) as u8;
            rgba[idx + 2] = b.round().clamp(0.0, 255.0) as u8;
            rgba[idx + 3] = (a * 255.0).round().clamp(0.0, 255.0) as u8;
        }
    }

    Image::new_owned(rgba, SIZE as u32, SIZE as u32)
}

pub fn setup_tray(app: &AppHandle, initial_snap: &AppSnapshot) -> tauri::Result<()> {
    let initial_key = compute_icon_key(initial_snap);
    let initial_icon = render_tray_icon(initial_key);

    app.manage(TrayHandles {
        last_icon_key: Mutex::new(Some(initial_key)),
    });

    TrayIconBuilder::with_id("lullrest-tray")
        .icon(initial_icon)
        .tooltip(build_tooltip(initial_snap))
        .show_menu_on_left_click(false)
        .show_menu_on_right_click(false)
        .on_tray_icon_event(|tray, event| match event {
            #[cfg(target_os = "macos")]
            TrayIconEvent::Click {
                button: MouseButton::Left | MouseButton::Right,
                button_state: MouseButtonState::Up,
                position,
                rect,
                ..
            } => {
                let app_handle = tray.app_handle().clone();
                tauri::async_runtime::spawn(async move {
                    overlay::toggle_tray_menu_at(&app_handle, position, rect);
                });
            }
            #[cfg(not(target_os = "macos"))]
            TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } => {
                let app_handle = tray.app_handle().clone();
                tauri::async_runtime::spawn(async move {
                    overlay::open_main_page(&app_handle, "home");
                });
            }
            #[cfg(not(target_os = "macos"))]
            TrayIconEvent::Click {
                button: MouseButton::Right,
                button_state: MouseButtonState::Up,
                position,
                rect,
                ..
            } => {
                let app_handle = tray.app_handle().clone();
                tauri::async_runtime::spawn(async move {
                    overlay::toggle_tray_menu_at(&app_handle, position, rect);
                });
            }
            _ => {}
        })
        .build(app)?;

    println!("[LullRest] System tray icon initialized successfully.");
    Ok(())
}

pub fn refresh_tray_status(app: &AppHandle, snap: &AppSnapshot) {
    let key = compute_icon_key(snap);
    let mut should_update_icon = false;

    if let Some(handles) = app.try_state::<TrayHandles>() {
        let mut last_key = lock_or_recover(&handles.last_icon_key);
        if *last_key != Some(key) {
            *last_key = Some(key);
            should_update_icon = true;
        }
    }

    if let Some(tray) = app.tray_by_id("lullrest-tray") {
        let _ = tray.set_tooltip(Some(build_tooltip(snap)));
        if should_update_icon {
            let _ = tray.set_icon(Some(render_tray_icon(key)));
        }
    }
}
