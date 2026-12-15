use serde::Serialize;
use tauri::ipc::Channel;
use tauri::{
    plugin::{PluginApi, PluginHandle},
    AppHandle, Runtime,
};

use crate::models::*;

#[cfg(target_os = "ios")]
tauri::ios_plugin_binding!(init_plugin_lullrest_mobile);

pub fn init<R: Runtime, C: serde::de::DeserializeOwned>(
    _app: &AppHandle<R>,
    api: PluginApi<R, C>,
) -> crate::Result<LullRestMobile<R>> {
    #[cfg(target_os = "android")]
    let handle = api.register_android_plugin("com.yangmingsjtu.lullrest.mobile", "LullRestMobilePlugin")?;
    #[cfg(target_os = "ios")]
    let handle = api.register_ios_plugin(init_plugin_lullrest_mobile)?;
    Ok(LullRestMobile(handle))
}

pub struct LullRestMobile<R: Runtime>(PluginHandle<R>);

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ChannelArgs {
    channel: Channel<NativeMobileEvent>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct KindArgs {
    kind: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct SystemBarsArgs {
    is_dark: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct RemindersArgs {
    reminders: Vec<ScheduledReminderPayload>,
}

impl<R: Runtime> LullRestMobile<R> {
    pub fn register_event_channel(&self, channel: Channel<NativeMobileEvent>) -> crate::Result<()> {
        self.0
            .run_mobile_plugin("registerEventChannel", ChannelArgs { channel })
            .map_err(Into::into)
    }

    pub fn sync_live_capsule(&self, payload: LiveCapsulePayload) -> crate::Result<()> {
        self.0
            .run_mobile_plugin("syncLiveCapsule", payload)
            .map_err(Into::into)
    }

    pub fn sync_system_overlay(&self, payload: SystemOverlayPayload) -> crate::Result<()> {
        self.0
            .run_mobile_plugin("syncSystemOverlay", payload)
            .map_err(Into::into)
    }

    pub fn send_break_notification(&self, payload: BreakNotificationPayload) -> crate::Result<()> {
        self.0
            .run_mobile_plugin("sendBreakNotification", payload)
            .map_err(Into::into)
    }

    pub fn cancel_break_notification(&self) -> crate::Result<()> {
        self.0
            .run_mobile_plugin("cancelBreakNotification", ())
            .map_err(Into::into)
    }

    pub fn schedule_upcoming_reminders(
        &self,
        reminders: Vec<ScheduledReminderPayload>,
    ) -> crate::Result<()> {
        self.0
            .run_mobile_plugin("scheduleUpcomingReminders", RemindersArgs { reminders })
            .map_err(Into::into)
    }

    pub fn get_permissions(&self) -> crate::Result<MobilePermissionsPayload> {
        self.0
            .run_mobile_plugin("getPermissions", ())
            .map_err(Into::into)
    }

    pub fn request_permission(&self, kind: String) -> crate::Result<()> {
        self.0
            .run_mobile_plugin("requestPermission", KindArgs { kind })
            .map_err(Into::into)
    }

    pub fn set_system_bars_theme(&self, is_dark: bool) -> crate::Result<()> {
        self.0
            .run_mobile_plugin("setSystemBarsTheme", SystemBarsArgs { is_dark })
            .map_err(Into::into)
    }

    pub fn poll_sensors(&self) -> crate::Result<MobileSensorPayload> {
        self.0
            .run_mobile_plugin("pollSensors", ())
            .map_err(Into::into)
    }
}
