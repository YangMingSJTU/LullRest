//! In-app update manager.
//!
//! Desktop (Windows / macOS / Linux): `tauri-plugin-updater` with signed artifacts and a
//! `latest.json` manifest. Flow: check -> download (verified against the embedded public key)
//! -> user confirms "install & restart" -> Windows runs the NSIS installer silently (its
//! pre-install hook silently uninstalls the old version first, keeping user data), macOS swaps
//! the `.app` bundle, then the app relaunches.
//!
//! Mobile: no in-app installer is possible; we only detect the newer tag and let the frontend
//! open the direct APK download link.
//!
//! Updates are never installed automatically: background checks only raise a badge.

use std::sync::Mutex;
use std::time::Duration;

use serde::Serialize;
use tauri::{AppHandle, Emitter, Manager};

#[cfg(desktop)]
use crate::scheduler::AppScheduler;
#[cfg(desktop)]
use crate::state::Phase;
use crate::state::lock_or_recover;
use crate::store;

pub const EVENT_UPDATE_STATUS: &str = "lullrest://update";

const BACKGROUND_FIRST_CHECK_DELAY: Duration = Duration::from_secs(10);
const BACKGROUND_CHECK_INTERVAL: Duration = Duration::from_secs(24 * 60 * 60);

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Default)]
#[serde(rename_all = "camelCase")]
#[cfg_attr(mobile, allow(dead_code))]
pub enum UpdatePhase {
    #[default]
    Idle,
    Checking,
    UpToDate,
    Available,
    Downloading,
    Ready,
    Installing,
    Error,
}

#[derive(Debug, Clone, Serialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct UpdateStatus {
    pub phase: UpdatePhase,
    pub current_version: String,
    /// Newer version announced by the release channel (without leading `v`).
    pub version: Option<String>,
    /// Release notes (Markdown) from `latest.json`.
    pub notes: Option<String>,
    pub downloaded: u64,
    pub total: Option<u64>,
    pub error: Option<String>,
    /// Set once after the app was upgraded (previous version), until dismissed.
    pub just_updated_from: Option<String>,
    /// Desktop can download & install inside the app; mobile opens the APK link instead.
    pub in_app_install: bool,
}

struct Inner {
    status: UpdateStatus,
    #[cfg(desktop)]
    pending: Option<tauri_plugin_updater::Update>,
    #[cfg(desktop)]
    bytes: Option<Vec<u8>>,
}

pub struct UpdateManager {
    inner: Mutex<Inner>,
}

impl UpdateManager {
    pub fn new(app: &AppHandle) -> Self {
        let current = app.package_info().version.to_string();
        let just_updated_from = detect_upgrade(app, &current);
        Self {
            inner: Mutex::new(Inner {
                status: UpdateStatus {
                    current_version: current,
                    just_updated_from,
                    in_app_install: cfg!(desktop),
                    ..UpdateStatus::default()
                },
                #[cfg(desktop)]
                pending: None,
                #[cfg(desktop)]
                bytes: None,
            }),
        }
    }

    pub fn status(&self) -> UpdateStatus {
        lock_or_recover(&self.inner).status.clone()
    }

    fn mutate<F: FnOnce(&mut UpdateStatus)>(&self, app: &AppHandle, f: F) -> UpdateStatus {
        let snap = {
            let mut inner = lock_or_recover(&self.inner);
            f(&mut inner.status);
            inner.status.clone()
        };
        let _ = app.emit(EVENT_UPDATE_STATUS, &snap);
        snap
    }

    pub fn dismiss_notice(&self, app: &AppHandle) -> UpdateStatus {
        self.mutate(app, |s| s.just_updated_from = None)
    }

    /// `manual`: user clicked "check". Background checks stay silent on errors and never
    /// interrupt an in-progress download / ready-to-install state.
    pub async fn check(&self, app: &AppHandle, manual: bool) -> UpdateStatus {
        {
            let status = self.status();
            if matches!(
                status.phase,
                UpdatePhase::Checking
                    | UpdatePhase::Downloading
                    | UpdatePhase::Ready
                    | UpdatePhase::Installing
            ) {
                return status;
            }
        }
        if manual {
            self.mutate(app, |s| {
                s.phase = UpdatePhase::Checking;
                s.error = None;
            });
        }

        match self.fetch(app).await {
            Ok(found) => self.apply_found(app, found),
            Err(err) => {
                eprintln!("[LullRest] Update check failed: {}", err);
                if manual {
                    self.mutate(app, |s| {
                        s.phase = UpdatePhase::Error;
                        s.version = None;
                        s.error = Some(err);
                    })
                } else {
                    self.status()
                }
            }
        }
    }

    #[cfg(desktop)]
    async fn fetch(&self, app: &AppHandle) -> Result<Option<(String, Option<String>)>, String> {
        use tauri_plugin_updater::UpdaterExt;
        let updater = app.updater().map_err(|e| e.to_string())?;
        let update = updater.check().await.map_err(|e| e.to_string())?;
        let found = update
            .as_ref()
            .map(|u| (u.version.clone(), u.body.clone().filter(|b| !b.trim().is_empty())));
        {
            let mut inner = lock_or_recover(&self.inner);
            // A different version invalidates previously downloaded bytes.
            let same = matches!((&inner.pending, &update), (Some(a), Some(b)) if a.version == b.version);
            if !same {
                inner.bytes = None;
            }
            inner.pending = update;
        }
        Ok(found)
    }

    #[cfg(mobile)]
    async fn fetch(&self, app: &AppHandle) -> Result<Option<(String, Option<String>)>, String> {
        let current = app.package_info().version.to_string();
        let tag = crate::updater::fetch_latest_tag(&current).await?;
        let remote = tag.trim().trim_start_matches(['v', 'V']).to_string();
        if is_newer_version(&remote, &current) {
            Ok(Some((remote, None)))
        } else {
            Ok(None)
        }
    }

    fn apply_found(&self, app: &AppHandle, found: Option<(String, Option<String>)>) -> UpdateStatus {
        self.mutate(app, |s| {
            s.error = None;
            s.downloaded = 0;
            s.total = None;
            match found {
                Some((version, notes)) => {
                    s.phase = UpdatePhase::Available;
                    s.version = Some(version);
                    s.notes = notes;
                }
                None => {
                    s.phase = UpdatePhase::UpToDate;
                    s.version = None;
                    s.notes = None;
                }
            }
        })
    }

    /// Download + signature verification. Progress is streamed via `EVENT_UPDATE_STATUS`.
    #[cfg(desktop)]
    pub async fn download(&self, app: &AppHandle) -> Result<UpdateStatus, String> {
        let update = {
            let inner = lock_or_recover(&self.inner);
            match inner.status.phase {
                UpdatePhase::Downloading | UpdatePhase::Installing => {
                    return Ok(inner.status.clone())
                }
                UpdatePhase::Ready if inner.bytes.is_some() => return Ok(inner.status.clone()),
                _ => {}
            }
            inner.pending.clone().ok_or_else(|| "No update available".to_string())?
        };

        self.mutate(app, |s| {
            s.phase = UpdatePhase::Downloading;
            s.downloaded = 0;
            s.total = None;
            s.error = None;
        });

        let mut downloaded: u64 = 0;
        let mut last_emit = std::time::Instant::now();
        let result = update
            .download(
                |chunk, total| {
                    downloaded += chunk as u64;
                    // Throttle UI events to ~8/s.
                    if last_emit.elapsed() >= Duration::from_millis(120) {
                        last_emit = std::time::Instant::now();
                        let d = downloaded;
                        self.mutate(app, |s| {
                            s.downloaded = d;
                            s.total = total;
                        });
                    }
                },
                || {},
            )
            .await;

        match result {
            Ok(bytes) => {
                let len = bytes.len() as u64;
                lock_or_recover(&self.inner).bytes = Some(bytes);
                Ok(self.mutate(app, |s| {
                    s.phase = UpdatePhase::Ready;
                    s.downloaded = len;
                    s.total = Some(len);
                }))
            }
            Err(err) => {
                let msg = err.to_string();
                eprintln!("[LullRest] Update download failed: {}", msg);
                Ok(self.mutate(app, |s| {
                    s.phase = UpdatePhase::Error;
                    s.error = Some(msg);
                }))
            }
        }
    }

    /// Installs the verified package and relaunches. Refused while a break is in progress.
    #[cfg(desktop)]
    pub fn install(&self, app: &AppHandle) -> Result<(), String> {
        if let Some(scheduler) = app.try_state::<AppScheduler>() {
            if matches!(
                scheduler.snapshot().phase,
                Phase::Preview { .. } | Phase::Resting { .. } | Phase::Dismissing { .. }
            ) {
                return Err("resting".to_string());
            }
        }

        let (update, bytes) = {
            let inner = lock_or_recover(&self.inner);
            match (&inner.pending, &inner.bytes) {
                (Some(u), Some(b)) => (u.clone(), b.clone()),
                _ => return Err("Update not downloaded".to_string()),
            }
        };

        self.mutate(app, |s| s.phase = UpdatePhase::Installing);

        // Flush state before the process is replaced.
        if let Some(scheduler) = app.try_state::<AppScheduler>() {
            scheduler.persist_stats(app);
            scheduler.persist_runtime_state(app);
        }
        crate::platform::desktop::tray::ALLOW_EXIT
            .store(true, std::sync::atomic::Ordering::SeqCst);

        // Windows: launches the silent NSIS installer (/S /UPDATE /R) and exits the process.
        if let Err(err) = update.install(bytes) {
            crate::platform::desktop::tray::ALLOW_EXIT
                .store(false, std::sync::atomic::Ordering::SeqCst);
            let msg = err.to_string();
            self.mutate(app, |s| {
                s.phase = UpdatePhase::Error;
                s.error = Some(msg.clone());
            });
            return Err(msg);
        }

        // macOS / Linux: bundle replaced in place, relaunch into the new version.
        app.restart();
    }

}

/// Background check: shortly after launch, then once a day. Silent on failure.
pub fn start_background_checks(app: AppHandle) {
    tauri::async_runtime::spawn(async move {
        tokio::time::sleep(BACKGROUND_FIRST_CHECK_DELAY).await;
        loop {
            if let Some(manager) = app.try_state::<UpdateManager>() {
                manager.check(&app, false).await;
            }
            tokio::time::sleep(BACKGROUND_CHECK_INTERVAL).await;
        }
    });
}

/// Records the running version and reports the previous one if this launch is an upgrade.
fn detect_upgrade(app: &AppHandle, current: &str) -> Option<String> {
    let previous = store::load_last_version(app);
    if previous.as_deref() != Some(current) {
        store::save_last_version(app, current);
    }
    previous.filter(|prev| is_newer_version(current, prev))
}

fn parse_version(ver: &str) -> Vec<u64> {
    ver.trim()
        .trim_start_matches(['v', 'V'])
        .split(['.', '-', '+'])
        .take(3)
        .map(|p| p.parse::<u64>().unwrap_or(0))
        .collect()
}

/// `true` when `candidate` is strictly newer than `base` (major.minor.patch).
pub fn is_newer_version(candidate: &str, base: &str) -> bool {
    let a = parse_version(candidate);
    let b = parse_version(base);
    for i in 0..3 {
        let x = a.get(i).copied().unwrap_or(0);
        let y = b.get(i).copied().unwrap_or(0);
        if x != y {
            return x > y;
        }
    }
    false
}

#[cfg(test)]
mod tests {
    use super::is_newer_version;

    #[test]
    fn compares_semver_triplets() {
        assert!(is_newer_version("0.2.5", "0.2.4"));
        assert!(is_newer_version("v0.3.0", "0.2.9"));
        assert!(is_newer_version("1.0.0", "0.99.99"));
        assert!(!is_newer_version("0.2.4", "0.2.4"));
        assert!(!is_newer_version("0.2.3", "0.2.4"));
        assert!(!is_newer_version("garbage", "0.2.4"));
    }
}
