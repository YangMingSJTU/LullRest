use tauri::{
    plugin::{Builder, TauriPlugin},
    Manager, Runtime,
};

pub mod models;

#[cfg(desktop)]
mod desktop;
#[cfg(mobile)]
mod mobile;

#[cfg(desktop)]
use desktop as imp;
#[cfg(mobile)]
use mobile as imp;

pub use imp::LullRestMobile;
pub use models::*;

pub type Result<T> = std::result::Result<T, Box<dyn std::error::Error>>;

pub trait LullRestMobileExt<R: Runtime> {
    fn lullrest_mobile(&self) -> &LullRestMobile<R>;
}

impl<R: Runtime, T: Manager<R>> LullRestMobileExt<R> for T {
    fn lullrest_mobile(&self) -> &LullRestMobile<R> {
        self.state::<LullRestMobile<R>>().inner()
    }
}

#[tauri::command]
fn get_permissions<R: Runtime>(app: tauri::AppHandle<R>) -> std::result::Result<MobilePermissionsPayload, String> {
    app.lullrest_mobile()
        .get_permissions()
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn request_permission<R: Runtime>(
    app: tauri::AppHandle<R>,
    kind: String,
) -> std::result::Result<(), String> {
    app.lullrest_mobile()
        .request_permission(kind)
        .map_err(|e| e.to_string())
}

#[tauri::command]
fn set_system_bars_theme<R: Runtime>(
    app: tauri::AppHandle<R>,
    is_dark: bool,
) -> std::result::Result<(), String> {
    app.lullrest_mobile()
        .set_system_bars_theme(is_dark)
        .map_err(|e| e.to_string())
}

pub fn init<R: Runtime>() -> TauriPlugin<R> {
    Builder::new("lullrest-mobile")
        .invoke_handler(tauri::generate_handler![
            get_permissions,
            request_permission,
            set_system_bars_theme
        ])
        .setup(|app, api| {
            let mobile_bridge = imp::init(app, api)?;
            app.manage(mobile_bridge);
            Ok(())
        })
        .build()
}
