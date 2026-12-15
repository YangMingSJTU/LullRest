use tauri::ipc::Channel;
use tauri::{plugin::PluginApi, AppHandle, Runtime};

use crate::models::*;

pub fn init<R: Runtime, C: serde::de::DeserializeOwned>(
    app: &AppHandle<R>,
    _api: PluginApi<R, C>,
) -> crate::Result<LullRestMobile<R>> {
    Ok(LullRestMobile(app.clone()))
}

pub struct LullRestMobile<R: Runtime>(#[allow(dead_code)] AppHandle<R>);

impl<R: Runtime> LullRestMobile<R> {
    pub fn register_event_channel(&self, _channel: Channel<NativeMobileEvent>) -> crate::Result<()> {
        Ok(())
    }

    pub fn sync_live_capsule(&self, _payload: LiveCapsulePayload) -> crate::Result<()> {
        Ok(())
    }

    pub fn sync_system_overlay(&self, _payload: SystemOverlayPayload) -> crate::Result<()> {
        Ok(())
    }

    pub fn send_break_notification(&self, _payload: BreakNotificationPayload) -> crate::Result<()> {
        Ok(())
    }

    pub fn cancel_break_notification(&self) -> crate::Result<()> {
        Ok(())
    }

    pub fn schedule_upcoming_reminders(
        &self,
        _reminders: Vec<ScheduledReminderPayload>,
    ) -> crate::Result<()> {
        Ok(())
    }

    pub fn get_permissions(&self) -> crate::Result<MobilePermissionsPayload> {
        Ok(MobilePermissionsPayload::default())
    }

    pub fn request_permission(&self, _kind: String) -> crate::Result<()> {
        Ok(())
    }

    pub fn set_system_bars_theme(&self, _is_dark: bool) -> crate::Result<()> {
        Ok(())
    }

    pub fn poll_sensors(&self) -> crate::Result<MobileSensorPayload> {
        Ok(MobileSensorPayload::default())
    }
}
