use std::fs;
use std::path::{Path, PathBuf};

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

use crate::state::{AppConfig, RuntimeState, TodayStats};
use crate::system;

const CONFIG_FILE: &str = "config.json";
const STATS_FILE: &str = "stats.json";
const RUNTIME_FILE: &str = "runtime_state.json";
const META_FILE: &str = "app_meta.json";

fn data_dir(app: &AppHandle) -> Option<PathBuf> {
    let dir = app.path().app_data_dir().ok()?;
    if !dir.exists() {
        let _ = fs::create_dir_all(&dir);
    }
    Some(dir)
}

/// Write to a sibling temporary file first and atomically rename over target
/// so sudden power loss or process termination never leaves a truncated JSON file.
fn write_atomic(target: &Path, content: &str) {
    let tmp = target.with_extension("json.tmp");
    if fs::write(&tmp, content).is_ok() {
        if fs::rename(&tmp, target).is_err() {
            let _ = fs::write(target, content);
            let _ = fs::remove_file(&tmp);
        }
    }
}

pub fn load_config(app: &AppHandle) -> AppConfig {
    let mut cfg = data_dir(app)
        .map(|d| d.join(CONFIG_FILE))
        .and_then(|p| fs::read_to_string(p).ok())
        .and_then(|raw| serde_json::from_str::<AppConfig>(&raw).ok())
        .unwrap_or_default();
    cfg.enforce_scientific_rhythm();
    cfg
}

pub fn save_config(app: &AppHandle, config: &AppConfig) {
    let Some(dir) = data_dir(app) else {
        return;
    };
    let path = dir.join(CONFIG_FILE);
    if let Ok(json) = serde_json::to_string_pretty(config) {
        write_atomic(&path, &json);
    }
}

pub fn load_today_stats(app: &AppHandle) -> TodayStats {
    let today = system::local_date_key();
    let loaded = data_dir(app)
        .map(|d| d.join(STATS_FILE))
        .and_then(|p| fs::read_to_string(p).ok())
        .and_then(|raw| serde_json::from_str::<TodayStats>(&raw).ok());

    match loaded {
        Some(stats) if stats.date == today => stats,
        _ => TodayStats {
            date: today,
            ..TodayStats::default()
        },
    }
}

pub fn save_stats(app: &AppHandle, stats: &TodayStats) {
    let Some(dir) = data_dir(app) else {
        return;
    };
    let path = dir.join(STATS_FILE);
    if let Ok(json) = serde_json::to_string_pretty(stats) {
        write_atomic(&path, &json);
    }
}

#[allow(dead_code)]
pub fn load_runtime_state(app: &AppHandle) -> Option<RuntimeState> {
    data_dir(app)
        .map(|d| d.join(RUNTIME_FILE))
        .and_then(|p| fs::read_to_string(p).ok())
        .and_then(|raw| serde_json::from_str::<RuntimeState>(&raw).ok())
}

pub fn save_runtime_state(app: &AppHandle, state: &RuntimeState) {
    let Some(dir) = data_dir(app) else {
        return;
    };
    let path = dir.join(RUNTIME_FILE);
    if let Ok(json) = serde_json::to_string_pretty(state) {
        write_atomic(&path, &json);
    }
}

#[derive(Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
struct AppMeta {
    last_version: Option<String>,
}

/// Version that last ran on this machine (used to show a one-time "updated to vX" notice).
pub fn load_last_version(app: &AppHandle) -> Option<String> {
    data_dir(app)
        .map(|d| d.join(META_FILE))
        .and_then(|p| fs::read_to_string(p).ok())
        .and_then(|raw| serde_json::from_str::<AppMeta>(&raw).ok())
        .and_then(|m| m.last_version)
}

pub fn save_last_version(app: &AppHandle, version: &str) {
    let Some(dir) = data_dir(app) else {
        return;
    };
    let meta = AppMeta {
        last_version: Some(version.to_string()),
    };
    if let Ok(json) = serde_json::to_string_pretty(&meta) {
        write_atomic(&dir.join(META_FILE), &json);
    }
}
