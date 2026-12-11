//! Cross-platform system sensors: user idle duration, fullscreen DND detection, and local date key.

#[cfg(target_os = "windows")]
mod imp {
    use std::mem::size_of;
    use windows_sys::Win32::Foundation::SYSTEMTIME;
    use windows_sys::Win32::System::SystemInformation::{GetLocalTime, GetTickCount};
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};
    use windows_sys::Win32::UI::Shell::{
        SHQueryUserNotificationState, QUNS_BUSY, QUNS_PRESENTATION_MODE, QUNS_QUIET_TIME,
        QUNS_RUNNING_D3D_FULL_SCREEN,
    };

    pub fn idle_seconds() -> u32 {
        unsafe {
            let mut info = LASTINPUTINFO {
                cbSize: size_of::<LASTINPUTINFO>() as u32,
                dwTime: 0,
            };
            if GetLastInputInfo(&mut info) == 0 {
                return 0;
            }
            let now = GetTickCount();
            let elapsed_ms = now.wrapping_sub(info.dwTime);
            elapsed_ms / 1000
        }
    }

    pub fn is_fullscreen_or_dnd_active() -> bool {
        unsafe {
            let mut state: i32 = 0;
            if SHQueryUserNotificationState(&mut state) != 0 {
                return false;
            }
            matches!(
                state,
                QUNS_BUSY
                    | QUNS_RUNNING_D3D_FULL_SCREEN
                    | QUNS_PRESENTATION_MODE
                    | QUNS_QUIET_TIME
            )
        }
    }

    pub fn local_date_key() -> String {
        unsafe {
            let mut st: SYSTEMTIME = std::mem::zeroed();
            GetLocalTime(&mut st);
            format!("{:04}-{:02}-{:02}", st.wYear, st.wMonth, st.wDay)
        }
    }
}

#[cfg(target_os = "macos")]
mod imp {
    use std::time::{SystemTime, UNIX_EPOCH};

    #[link(name = "CoreGraphics", kind = "framework")]
    extern "C" {
        fn CGEventSourceSecondsSinceLastEventType(source_state_id: i32, event_type: u32) -> f64;
    }

    // kCGEventSourceStateCombinedSessionState = 0, kCGAnyInputEventType = !0u32
    pub fn idle_seconds() -> u32 {
        unsafe {
            let secs = CGEventSourceSecondsSinceLastEventType(0, u32::MAX);
            if secs.is_finite() && secs >= 0.0 {
                secs as u32
            } else {
                0
            }
        }
    }

    pub fn is_fullscreen_or_dnd_active() -> bool {
        // Basic fallback on macOS; full Space/frontmost fullscreen probe can be extended cleanly.
        false
    }

    pub fn local_date_key() -> String {
        let secs = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
        let days = secs / 86_400;
        format!("day-{}", days)
    }
}

#[cfg(not(any(target_os = "windows", target_os = "macos")))]
mod imp {
    use std::time::{SystemTime, UNIX_EPOCH};

    pub fn idle_seconds() -> u32 {
        0
    }

    pub fn is_fullscreen_or_dnd_active() -> bool {
        false
    }

    pub fn local_date_key() -> String {
        let secs = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
        format!("day-{}", secs / 86_400)
    }
}

pub fn idle_seconds() -> u32 {
    imp::idle_seconds()
}

pub fn is_fullscreen_or_dnd_active() -> bool {
    imp::is_fullscreen_or_dnd_active()
}

pub fn local_date_key() -> String {
    imp::local_date_key()
}
