use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

use crate::state::{AppConfig, TodayStats};
use crate::system;

const CONFIG_FILE: &str = "config.json";
const STATS_FILE: &str = "stats.json";

fn data_dir(app: &AppHandle) -> Option<PathBuf> {
    let dir = app.path().app_data_dir().ok()?;
    if !dir.exists() {
        let _ = fs::create_dir_all(&dir);
    }
    Some(dir)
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
        let _ = fs::write(path, json);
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
        let _ = fs::write(path, json);
    }
}
