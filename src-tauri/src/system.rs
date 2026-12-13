//! Cross-platform system sensors: user idle duration, fullscreen DND detection,
//! local date key, and lightweight single-instance coordination.

#[cfg(target_os = "windows")]
mod imp {
    use std::ffi::c_void;
    use std::mem::size_of;
    use windows_sys::Win32::Foundation::{
        CloseHandle, GetLastError, ERROR_ACCESS_DENIED, ERROR_ALREADY_EXISTS, HANDLE, HWND, RECT,
        SYSTEMTIME,
    };
    use windows_sys::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_EXTENDED_FRAME_BOUNDS};
    use windows_sys::Win32::Graphics::Gdi::{
        GetMonitorInfoW, MonitorFromWindow, MONITORINFO, MONITOR_DEFAULTTONEAREST,
    };
    use windows_sys::Win32::System::StationsAndDesktops::{CloseDesktop, OpenInputDesktop};
    use windows_sys::Win32::System::SystemInformation::{GetLocalTime, GetTickCount};
    use windows_sys::Win32::System::Threading::{
        CreateEventW, CreateMutexW, OpenEventW, SetEvent, WaitForSingleObject,
        EVENT_MODIFY_STATE, INFINITE,
    };
    use windows_sys::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};
    use windows_sys::Win32::UI::Shell::{
        SHQueryUserNotificationState, ShellExecuteW, QUNS_NOT_PRESENT, QUNS_PRESENTATION_MODE,
        QUNS_RUNNING_D3D_FULL_SCREEN,
    };
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetClassNameW, GetForegroundWindow, GetWindowLongW, GetWindowRect,
        GetWindowTextW, GetWindowThreadProcessId, IsIconic, IsWindowVisible, IsZoomed,
        GWL_STYLE, SW_SHOWNORMAL, WS_CAPTION, WS_THICKFRAME,
    };

    fn to_wide_null(s: &str) -> Vec<u16> {
        s.encode_utf16().chain(std::iter::once(0)).collect()
    }

    const INSTANCE_MUTEX_NAME: &str = "Local\\LullRest_SingleInstance_v1";
    const WAKE_EVENT_NAME: &str = "Local\\LullRest_WakeMain_v1";

    pub struct SingleInstanceGuard {
        _mutex_handle: HANDLE,
        wake_event: HANDLE,
    }

    // Win32 synchronization handles are thread-safe kernel objects.
    unsafe impl Send for SingleInstanceGuard {}
    unsafe impl Sync for SingleInstanceGuard {}

    impl SingleInstanceGuard {
        /// Blocks until a second instance signals the wake event, invoking `on_wake` each time.
        pub fn spawn_wake_listener<F>(self, on_wake: F)
        where
            F: Fn() + Send + 'static,
        {
            std::thread::spawn(move || {
                // Move whole `self` into the thread so `SingleInstanceGuard: Send` applies
                let guard = self;
                let event = guard.wake_event;
                if event.is_null() {
                    return;
                }
                loop {
                    let wait = unsafe { WaitForSingleObject(event, INFINITE) };
                    if wait == 0 {
                        on_wake();
                    } else {
                        break;
                    }
                }
            });
        }
    }

    /// Acquires the single-instance lock. If another instance is already running,
    /// signals it to open its main window and returns `None`.
    pub fn acquire_single_instance() -> Option<SingleInstanceGuard> {
        unsafe {
            let mutex_name = to_wide_null(INSTANCE_MUTEX_NAME);
            let handle = CreateMutexW(std::ptr::null(), 0, mutex_name.as_ptr());
            if handle.is_null() {
                return Some(SingleInstanceGuard {
                    _mutex_handle: std::ptr::null_mut(),
                    wake_event: std::ptr::null_mut(),
                });
            }

            if GetLastError() == ERROR_ALREADY_EXISTS {
                let event_name = to_wide_null(WAKE_EVENT_NAME);
                let existing = OpenEventW(EVENT_MODIFY_STATE, 0, event_name.as_ptr());
                if !existing.is_null() {
                    let _ = SetEvent(existing);
                    let _ = CloseHandle(existing);
                }
                let _ = CloseHandle(handle);
                return None;
            }

            // Auto-reset event: each signal wakes the primary instance once
            let event_name = to_wide_null(WAKE_EVENT_NAME);
            let wake_event = CreateEventW(std::ptr::null(), 0, 0, event_name.as_ptr());
            Some(SingleInstanceGuard {
                _mutex_handle: handle,
                wake_event,
            })
        }
    }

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

    fn get_window_bounds(hwnd: HWND) -> Option<RECT> {
        unsafe {
            let mut rect: RECT = std::mem::zeroed();
            let hr = DwmGetWindowAttribute(
                hwnd,
                DWMWA_EXTENDED_FRAME_BOUNDS as u32,
                &mut rect as *mut RECT as *mut c_void,
                size_of::<RECT>() as u32,
            );
            if hr == 0 {
                return Some(rect);
            }
            if GetWindowRect(hwnd, &mut rect) != 0 {
                return Some(rect);
            }
            None
        }
    }

    fn is_shell_or_desktop_class(hwnd: HWND) -> bool {
        unsafe {
            let mut buf = [0u16; 128];
            let len = GetClassNameW(hwnd, buf.as_mut_ptr(), buf.len() as i32);
            if len <= 0 {
                return false;
            }
            let name = String::from_utf16_lossy(&buf[..len as usize]);
            matches!(
                name.as_str(),
                "Progman"
                    | "WorkerW"
                    | "Shell_TrayWnd"
                    | "Shell_SecondaryTrayWnd"
                    | "Windows.UI.Core.CoreWindow"
            )
        }
    }

    /// Detects true fullscreen apps (exclusive D3D games, presentation mode, borderless fullscreen,
    /// F11 / video fullscreen) without false positives from Windows Focus Assist, desktop/taskbar,
    /// maximized windows, or LullRest's own overlays.
    pub fn is_fullscreen_or_dnd_active() -> bool {
        unsafe {
            let mut state: i32 = 0;
            if SHQueryUserNotificationState(&mut state) == 0
                && matches!(state, QUNS_RUNNING_D3D_FULL_SCREEN | QUNS_PRESENTATION_MODE)
            {
                return true;
            }

            let hwnd = GetForegroundWindow();
            if hwnd.is_null() || IsWindowVisible(hwnd) == 0 || IsIconic(hwnd) != 0 {
                return false;
            }

            // Never treat LullRest's own windows as fullscreen DND
            let mut fg_pid: u32 = 0;
            GetWindowThreadProcessId(hwnd, &mut fg_pid);
            if fg_pid == std::process::id() {
                return false;
            }

            if is_shell_or_desktop_class(hwnd) {
                return false;
            }

            let Some(win_rect) = get_window_bounds(hwnd) else {
                return false;
            };

            let monitor = MonitorFromWindow(hwnd, MONITOR_DEFAULTTONEAREST);
            if monitor.is_null() {
                return false;
            }

            let mut mi: MONITORINFO = std::mem::zeroed();
            mi.cbSize = size_of::<MONITORINFO>() as u32;
            if GetMonitorInfoW(monitor, &mut mi) == 0 {
                return false;
            }

            let mon = mi.rcMonitor;
            let work = mi.rcWork;
            let tol = 2;

            let covers_full_monitor = win_rect.left <= mon.left + tol
                && win_rect.top <= mon.top + tol
                && win_rect.right >= mon.right - tol
                && win_rect.bottom >= mon.bottom - tol;

            if !covers_full_monitor {
                return false;
            }

            let taskbar_autohidden = (work.left - mon.left).abs() <= tol
                && (work.top - mon.top).abs() <= tol
                && (work.right - mon.right).abs() <= tol
                && (work.bottom - mon.bottom).abs() <= tol;

            if taskbar_autohidden {
                let style = GetWindowLongW(hwnd, GWL_STYLE) as u32;
                let has_standard_chrome =
                    (style & WS_CAPTION) == WS_CAPTION && (style & WS_THICKFRAME) != 0;
                if IsZoomed(hwnd) != 0 && has_standard_chrome {
                    return false;
                }
            }

            true
        }
    }

    pub fn is_screen_locked() -> bool {
        unsafe {
            let mut state: i32 = 0;
            if SHQueryUserNotificationState(&mut state) == 0 && state == QUNS_NOT_PRESENT {
                return true;
            }

            // Fallback desktop access check: Winlogon secure desktop denies switch access while locked.
            const DESKTOP_SWITCHDESKTOP: u32 = 0x0100;
            let hdesk = OpenInputDesktop(0, 0, DESKTOP_SWITCHDESKTOP);
            if !hdesk.is_null() {
                let _ = CloseDesktop(hdesk);
                false
            } else {
                GetLastError() == ERROR_ACCESS_DENIED
            }
        }
    }

    pub fn local_date_key() -> String {
        unsafe {
            let mut st: SYSTEMTIME = std::mem::zeroed();
            GetLocalTime(&mut st);
            format!("{:04}-{:02}-{:02}", st.wYear, st.wMonth, st.wDay)
        }
    }

    pub fn local_time_hms() -> String {
        unsafe {
            let mut st: SYSTEMTIME = std::mem::zeroed();
            GetLocalTime(&mut st);
            format!("{:02}:{:02}:{:02}", st.wHour, st.wMinute, st.wSecond)
        }
    }

    pub fn foreground_window_info() -> (String, String) {
        unsafe {
            let hwnd = GetForegroundWindow();
            if hwnd.is_null() {
                return (String::new(), String::new());
            }
            let mut class_buf = [0u16; 128];
            let class_len = GetClassNameW(hwnd, class_buf.as_mut_ptr(), class_buf.len() as i32);
            let class_name = if class_len > 0 {
                String::from_utf16_lossy(&class_buf[..class_len as usize])
            } else {
                String::new()
            };

            let mut title_buf = [0u16; 256];
            let title_len = GetWindowTextW(hwnd, title_buf.as_mut_ptr(), title_buf.len() as i32);
            let title = if title_len > 0 {
                String::from_utf16_lossy(&title_buf[..title_len as usize])
            } else {
                String::new()
            };

            (class_name, title)
        }
    }

    pub fn open_directory(path: &std::path::Path) -> Result<(), String> {
        let op = to_wide_null("open");
        let target = to_wide_null(&path.to_string_lossy());
        let ret = unsafe {
            ShellExecuteW(
                std::ptr::null_mut(),
                op.as_ptr(),
                target.as_ptr(),
                std::ptr::null(),
                std::ptr::null(),
                SW_SHOWNORMAL,
            )
        };
        if (ret as isize) > 32 {
            Ok(())
        } else {
            Err(format!("Failed to open directory (code {})", ret as isize))
        }
    }

    pub fn open_url(url: &str) -> Result<(), String> {
        let op = to_wide_null("open");
        let target = to_wide_null(url);
        let ret = unsafe {
            ShellExecuteW(
                std::ptr::null_mut(),
                op.as_ptr(),
                target.as_ptr(),
                std::ptr::null(),
                std::ptr::null(),
                SW_SHOWNORMAL,
            )
        };
        if (ret as isize) > 32 {
            Ok(())
        } else {
            Err(format!("Failed to open URL (code {})", ret as isize))
        }
    }
}

#[cfg(target_os = "macos")]
mod imp {
    use std::time::{SystemTime, UNIX_EPOCH};

    pub struct SingleInstanceGuard;

    impl SingleInstanceGuard {
        pub fn spawn_wake_listener<F>(self, _on_wake: F)
        where
            F: Fn() + Send + 'static,
        {
        }
    }

    pub fn acquire_single_instance() -> Option<SingleInstanceGuard> {
        Some(SingleInstanceGuard)
    }

    #[repr(C)]
    #[allow(dead_code)]
    struct LibcTm {
        tm_sec: i32,
        tm_min: i32,
        tm_hour: i32,
        tm_mday: i32,
        tm_mon: i32,
        tm_year: i32,
        tm_wday: i32,
        tm_yday: i32,
        tm_isdst: i32,
        tm_gmtoff: isize,
        tm_zone: *const i8,
    }

    #[link(name = "CoreGraphics", kind = "framework")]
    extern "C" {
        fn CGEventSourceSecondsSinceLastEventType(source_state_id: i32, event_type: u32) -> f64;
        fn CGSessionCopyCurrentDictionary() -> *const std::ffi::c_void;
    }

    #[link(name = "CoreFoundation", kind = "framework")]
    extern "C" {
        fn CFStringCreateWithCString(
            alloc: *const std::ffi::c_void,
            c_str: *const std::os::raw::c_char,
            encoding: u32,
        ) -> *const std::ffi::c_void;
        fn CFDictionaryGetValue(
            dict: *const std::ffi::c_void,
            key: *const std::ffi::c_void,
        ) -> *const std::ffi::c_void;
        fn CFGetTypeID(cf: *const std::ffi::c_void) -> usize;
        fn CFBooleanGetTypeID() -> usize;
        fn CFBooleanGetValue(boolean: *const std::ffi::c_void) -> u8;
        fn CFRelease(cf: *const std::ffi::c_void);
    }

    extern "C" {
        fn localtime_r(timep: *const i64, result: *mut LibcTm) -> *mut LibcTm;
    }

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
        false
    }

    pub fn is_screen_locked() -> bool {
        const K_CF_STRING_ENCODING_UTF8: u32 = 0x0800_0100;
        unsafe {
            let dict = CGSessionCopyCurrentDictionary();
            if dict.is_null() {
                return false;
            }
            let key_cstr = b"CGSSessionScreenIsLocked\0";
            let key = CFStringCreateWithCString(
                std::ptr::null(),
                key_cstr.as_ptr() as *const std::os::raw::c_char,
                K_CF_STRING_ENCODING_UTF8,
            );
            let locked = if !key.is_null() {
                let val = CFDictionaryGetValue(dict, key);
                let is_locked = !val.is_null()
                    && CFGetTypeID(val) == CFBooleanGetTypeID()
                    && CFBooleanGetValue(val) != 0;
                CFRelease(key);
                is_locked
            } else {
                false
            };
            CFRelease(dict);
            locked
        }
    }

    pub fn local_date_key() -> String {
        let secs = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_secs() as i64)
            .unwrap_or(0);
        unsafe {
            let mut tm: LibcTm = std::mem::zeroed();
            if !localtime_r(&secs, &mut tm).is_null() {
                return format!(
                    "{:04}-{:02}-{:02}",
                    tm.tm_year + 1900,
                    tm.tm_mon + 1,
                    tm.tm_mday
                );
            }
        }
        format!("day-{}", secs / 86_400)
    }

    pub fn local_time_hms() -> String {
        let secs = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_secs() as i64)
            .unwrap_or(0);
        unsafe {
            let mut tm: LibcTm = std::mem::zeroed();
            if !localtime_r(&secs, &mut tm).is_null() {
                return format!("{:02}:{:02}:{:02}", tm.tm_hour, tm.tm_min, tm.tm_sec);
            }
        }
        "00:00:00".to_string()
    }

    pub fn foreground_window_info() -> (String, String) {
        (String::new(), String::new())
    }

    pub fn open_directory(path: &std::path::Path) -> Result<(), String> {
        std::process::Command::new("open")
            .arg(path)
            .spawn()
            .map(|_| ())
            .map_err(|e| e.to_string())
    }

    pub fn open_url(url: &str) -> Result<(), String> {
        std::process::Command::new("open")
            .arg(url)
            .spawn()
            .map(|_| ())
            .map_err(|e| e.to_string())
    }
}

#[cfg(not(any(target_os = "windows", target_os = "macos")))]
mod imp {
    use std::time::{SystemTime, UNIX_EPOCH};

    pub struct SingleInstanceGuard;

    impl SingleInstanceGuard {
        pub fn spawn_wake_listener<F>(self, _on_wake: F)
        where
            F: Fn() + Send + 'static,
        {
        }
    }

    pub fn acquire_single_instance() -> Option<SingleInstanceGuard> {
        Some(SingleInstanceGuard)
    }

    pub fn idle_seconds() -> u32 {
        0
    }

    pub fn is_fullscreen_or_dnd_active() -> bool {
        false
    }

    pub fn is_screen_locked() -> bool {
        false
    }

    pub fn local_date_key() -> String {
        let secs = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
        format!("day-{}", secs / 86_400)
    }

    pub fn local_time_hms() -> String {
        let secs = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_secs() % 86_400)
            .unwrap_or(0);
        format!(
            "{:02}:{:02}:{:02}",
            secs / 3600,
            (secs % 3600) / 60,
            secs % 60
        )
    }

    pub fn foreground_window_info() -> (String, String) {
        (String::new(), String::new())
    }

    pub fn open_directory(path: &std::path::Path) -> Result<(), String> {
        std::process::Command::new("xdg-open")
            .arg(path)
            .spawn()
            .map(|_| ())
            .map_err(|e| e.to_string())
    }

    pub fn open_url(url: &str) -> Result<(), String> {
        std::process::Command::new("xdg-open")
            .arg(url)
            .spawn()
            .map(|_| ())
            .map_err(|e| e.to_string())
    }
}

pub use imp::SingleInstanceGuard;

pub fn acquire_single_instance() -> Option<SingleInstanceGuard> {
    imp::acquire_single_instance()
}

pub fn idle_seconds() -> u32 {
    imp::idle_seconds()
}

pub fn is_fullscreen_or_dnd_active() -> bool {
    imp::is_fullscreen_or_dnd_active()
}

pub fn is_screen_locked() -> bool {
    imp::is_screen_locked()
}

pub fn local_date_key() -> String {
    imp::local_date_key()
}

pub fn local_time_hms() -> String {
    imp::local_time_hms()
}

pub fn foreground_window_info() -> (String, String) {
    imp::foreground_window_info()
}

pub fn open_directory(path: &std::path::Path) -> Result<(), String> {
    std::fs::create_dir_all(path).map_err(|e| e.to_string())?;
    imp::open_directory(path)
}

fn is_allowed_external_url(url: &str) -> bool {
    const ALLOWED_REPO: &str = "https://github.com/YangMingSJTU/LullRest";
    const ALLOWED_SCIENTIFIC_URLS: &[&str] = &[
        "https://pubmed.ncbi.nlm.nih.gov/8426634/",
        "https://pubmed.ncbi.nlm.nih.gov/35963776/",
        "https://pubmed.ncbi.nlm.nih.gov/36728338/",
    ];

    url == ALLOWED_REPO
        || url.starts_with("https://github.com/YangMingSJTU/LullRest/")
        || ALLOWED_SCIENTIFIC_URLS.contains(&url)
}

pub fn open_external_url(url: &str) -> Result<(), String> {
    if !is_allowed_external_url(url) {
        return Err("URL not allowed".to_string());
    }
    imp::open_url(url)
}

#[cfg(test)]
mod tests {
    use super::is_allowed_external_url;

    #[test]
    fn allows_repo_and_scientific_pubmed_urls() {
        assert!(is_allowed_external_url(
            "https://github.com/YangMingSJTU/LullRest"
        ));
        assert!(is_allowed_external_url(
            "https://github.com/YangMingSJTU/LullRest/releases/latest"
        ));
        assert!(is_allowed_external_url(
            "https://pubmed.ncbi.nlm.nih.gov/8426634/"
        ));
        assert!(is_allowed_external_url(
            "https://pubmed.ncbi.nlm.nih.gov/35963776/"
        ));
        assert!(is_allowed_external_url(
            "https://pubmed.ncbi.nlm.nih.gov/36728338/"
        ));
    }

    #[test]
    fn rejects_unlisted_external_urls() {
        assert!(!is_allowed_external_url("https://example.com/"));
        assert!(!is_allowed_external_url(
            "https://github.com/YangMingSJTU/LullRest.evil.com"
        ));
        assert!(!is_allowed_external_url(
            "https://pubmed.ncbi.nlm.nih.gov/99999999/"
        ));
    }
}
