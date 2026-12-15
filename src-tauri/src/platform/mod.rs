#[cfg(not(any(target_os = "android", target_os = "ios")))]
pub mod desktop;

#[cfg(any(target_os = "android", target_os = "ios"))]
pub mod mobile;

#[cfg(not(any(target_os = "android", target_os = "ios")))]
use desktop as imp;

#[cfg(any(target_os = "android", target_os = "ios"))]
use mobile as imp;

use tauri::AppHandle;

use crate::fsm::TransitionEffects;
use crate::state::{AppSnapshot, MobilePermissions, PlatformCapabilities, StateTransition};

#[derive(Debug, Default, Clone)]
pub struct SensorReading {
    pub idle_sec: u32,
    pub fullscreen_now: bool,
    pub screen_locked: bool,
    pub system_dnd: bool,
    pub foreground_class: String,
    pub foreground_title: String,
}

pub fn capabilities() -> PlatformCapabilities {
    imp::capabilities()
}

pub fn ensure_monitors(app: &AppHandle) -> usize {
    imp::ensure_monitors(app)
}

pub fn apply_effects(app: &AppHandle, fx: &TransitionEffects, snap: &AppSnapshot) {
    imp::apply_effects(app, fx, snap);
}

pub fn emit_snapshot(app: &AppHandle, snap: &AppSnapshot, force_aux: bool) {
    imp::emit_snapshot(app, snap, force_aux);
}

pub fn emit_transition(app: &AppHandle, tr: &StateTransition) {
    imp::emit_transition(app, tr);
}

pub fn refresh_status_surface(app: &AppHandle, snap: &AppSnapshot) {
    imp::refresh_status_surface(app, snap);
}

pub fn poll_sensors(app: &AppHandle, include_fg: bool) -> SensorReading {
    imp::poll_sensors(app, include_fg)
}

#[cfg(any(target_os = "android", target_os = "ios"))]
pub fn bootstrap_mobile(app: &AppHandle) {
    imp::bootstrap_mobile(app);
}

#[cfg(any(target_os = "android", target_os = "ios"))]
pub fn get_permissions(app: &AppHandle) -> MobilePermissions {
    imp::get_permissions(app)
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
pub fn get_permissions(_app: &AppHandle) -> MobilePermissions {
    MobilePermissions::default()
}

#[cfg(any(target_os = "android", target_os = "ios"))]
pub fn request_permission(app: &AppHandle, kind: String) -> Result<(), String> {
    imp::request_permission(app, kind)
}

#[cfg(not(any(target_os = "android", target_os = "ios")))]
pub fn request_permission(_app: &AppHandle, _kind: String) -> Result<(), String> {
    Ok(())
}
