use tauri_plugin_lullrest_mobile::{
    BreakNotificationPayload, LiveCapsulePayload, ScheduledReminderPayload, SystemOverlayPayload,
};

use crate::state::{
    AppSnapshot, BreakKind, GlobalStatus, Phase, ScheduledReminder, SKIP_HOLD_TIERS_MS,
};
use crate::system;

fn is_zh_language(pref: &str) -> bool {
    match pref {
        "zh" => true,
        "en" => false,
        _ => std::env::var("LANG")
            .map(|v| !v.to_ascii_lowercase().starts_with("en"))
            .unwrap_or(true),
    }
}

fn format_mm_ss(sec: u32) -> String {
    let m = sec / 60;
    let s = sec % 60;
    format!("{:02}:{:02}", m, s)
}

pub fn build_live_capsule_payload(snap: &AppSnapshot) -> LiveCapsulePayload {
    let zh = is_zh_language(&snap.config.language);
    let now_ms = system::now_epoch_ms();

    let (phase_type, break_kind, remaining_sec, total_sec) = match &snap.phase {
        Phase::Preview {
            kind,
            remaining_sec,
            total_sec,
            ..
        } => (
            "preview".to_string(),
            match kind {
                BreakKind::Short => "short",
                BreakKind::Long => "long",
            }
            .to_string(),
            *remaining_sec,
            (*total_sec).max(1),
        ),
        Phase::Resting {
            kind,
            remaining_sec,
            total_sec,
            ..
        } => (
            "resting".to_string(),
            match kind {
                BreakKind::Short => "short",
                BreakKind::Long => "long",
            }
            .to_string(),
            *remaining_sec,
            (*total_sec).max(1),
        ),
        _ => {
            // A postponed break keeps the normal countdown, but on the postpone scale.
            let (remaining, total) = match &snap.postponed {
                Some(p) => (p.remaining_sec, p.total_sec.max(1)),
                None => (
                    snap.next_break_sec,
                    snap.config.short_break_interval_min.max(1) * 60,
                ),
            };
            (
                "active".to_string(),
                match snap.next_break_kind {
                    BreakKind::Short => "short",
                    BreakKind::Long => "long",
                }
                .to_string(),
                remaining,
                total,
            )
        }
    };

    let status = match snap.status {
        GlobalStatus::Active => "active",
        GlobalStatus::Paused => "paused",
        GlobalStatus::FullscreenDnd => "fullscreenDnd",
        GlobalStatus::SystemDnd => "systemDnd",
        GlobalStatus::IdlePaused => "idlePaused",
        GlobalStatus::Preview => "preview",
        GlobalStatus::Resting => "resting",
    }
    .to_string();

    let target_epoch_ms = now_ms + (remaining_sec as u64) * 1000;

    let (title, body, short_critical_text) = match snap.status {
        GlobalStatus::Paused => {
            let mmss = format_mm_ss(remaining_sec);
            if zh {
                ("已暂停".into(), "点击继续".into(), mmss)
            } else {
                ("Paused".into(), "Tap to resume".into(), mmss)
            }
        }
        GlobalStatus::SystemDnd | GlobalStatus::FullscreenDnd => {
            let mmss = format_mm_ss(remaining_sec);
            if zh {
                ("系统勿扰".into(), "勿扰期间自动暂停 · 点击切换".into(), mmss)
            } else {
                ("Do Not Disturb".into(), "Paused during DND · Tap to toggle".into(), mmss)
            }
        }
        GlobalStatus::IdlePaused => {
            let mmss = format_mm_ss(remaining_sec);
            if zh {
                ("离开暂停".into(), "亮屏后自动恢复".into(), mmss)
            } else {
                ("Idle Paused".into(), "Resumes when active".into(), mmss)
            }
        }
        GlobalStatus::Preview => {
            let is_long = break_kind == "long";
            let mmss = format_mm_ss(remaining_sec);
            if zh {
                (
                    if is_long { "即将久坐长休" } else { "即将护眼短休" }.into(),
                    "点击暂停".into(),
                    mmss,
                )
            } else {
                (
                    if is_long { "Long break soon" } else { "Eye break soon" }.into(),
                    "Tap to pause".into(),
                    mmss,
                )
            }
        }
        GlobalStatus::Resting => {
            let is_long = break_kind == "long";
            let mmss = format_mm_ss(remaining_sec);
            if zh {
                (
                    if is_long { "久坐长休中" } else { "护眼短休中" }.into(),
                    "点击暂停".into(),
                    mmss,
                )
            } else {
                (
                    if is_long { "Long break" } else { "Eye break" }.into(),
                    "Tap to pause".into(),
                    mmss,
                )
            }
        }
        GlobalStatus::Active => {
            let is_long = snap.next_break_kind == BreakKind::Long;
            let mmss = format_mm_ss(remaining_sec);
            if zh {
                (
                    if is_long { "久坐长休" } else { "护眼短休" }.into(),
                    "点击暂停".into(),
                    mmss,
                )
            } else {
                (
                    if is_long { "Long break" } else { "Eye break" }.into(),
                    "Tap to pause".into(),
                    mmss,
                )
            }
        }
    };

    LiveCapsulePayload {
        status,
        phase_type,
        break_kind,
        remaining_sec,
        total_sec,
        target_epoch_ms,
        paused: snap.paused,
        title,
        body,
        short_critical_text,
        pause_label: if zh { "暂停" } else { "Pause" }.to_string(),
        resume_label: if zh { "继续" } else { "Resume" }.to_string(),
        rest_now_label: if zh { "立即休息" } else { "Rest now" }.to_string(),
        skip_label: if zh { "跳过本次休息" } else { "Skip break" }.to_string(),
        // Preview: one-shot "Postpone" action (blank hides it).
        postpone_label: match &snap.phase {
            Phase::Preview {
                can_postpone: true,
                trial: false,
                ..
            } => if zh { "推迟一下" } else { "Later" }.to_string(),
            _ => String::new(),
        },
        // Preview and postponed countdown both offer "Rest now" from the shade.
        rest_now_action: matches!(snap.phase, Phase::Preview { trial: false, .. })
            || (snap.postponed.is_some() && snap.status == GlobalStatus::Active),
        minimal: !snap.config.mobile_status_card,
    }
}

pub fn build_system_overlay_payload(snap: &AppSnapshot) -> SystemOverlayPayload {
    let zh = is_zh_language(&snap.config.language);
    let enabled = snap.config.mobile_overlay_enabled && !matches!(snap.phase, Phase::Idle);

    let (phase_type, break_kind, blink_seq, remaining_sec, total_sec, elapsed_sec, trial) =
        match &snap.phase {
            Phase::Blink { seq, trial } => ("blink", "short", *seq, 0, 1, 0, *trial),
            Phase::Preview {
                kind,
                remaining_sec,
                total_sec,
                trial,
                ..
            } => (
                "preview",
                match kind {
                    BreakKind::Short => "short",
                    BreakKind::Long => "long",
                },
                0,
                *remaining_sec,
                (*total_sec).max(1),
                0,
                *trial,
            ),
            Phase::Resting {
                kind,
                remaining_sec,
                total_sec,
                elapsed_sec,
                trial,
                ..
            } => (
                "resting",
                match kind {
                    BreakKind::Short => "short",
                    BreakKind::Long => "long",
                },
                0,
                *remaining_sec,
                (*total_sec).max(1),
                *elapsed_sec,
                *trial,
            ),
            Phase::Dismissing { kind, trial, .. } => (
                "dismissing",
                match kind {
                    BreakKind::Short => "short",
                    BreakKind::Long => "long",
                },
                0,
                0,
                1,
                0,
                *trial,
            ),
            Phase::Idle => ("idle", "short", 0, 0, 1, 0, false),
        };

    let is_long = break_kind == "long";
    let is_inhale = (elapsed_sec / 4) % 2 == 0;

    let (badge_text, title_text, subtitle_text, breath_text) = if zh {
        if is_long {
            (
                "久坐舒展".to_string(),
                "站起来活动一下".to_string(),
                "起身走动 · 舒展肩颈 · 喝口水".to_string(),
                if is_inhale {
                    "深吸气 · 舒展双肩"
                } else {
                    "轻呼气 · 起身走动"
                }
                .to_string(),
            )
        } else {
            (
                "20-20-20 护眼".to_string(),
                "让眼睛歇一歇".to_string(),
                "远眺 6 米外 · 缓慢深眨眼".to_string(),
                if is_inhale {
                    "缓慢吸气 · 放松眼周"
                } else {
                    "轻柔呼气 · 远眺六米"
                }
                .to_string(),
            )
        }
    } else if is_long {
        (
            "Move & Stretch".to_string(),
            "Time to Stand Up".to_string(),
            "Step away · Roll shoulders · Hydrate".to_string(),
            if is_inhale {
                "Breathe in · Roll shoulders"
            } else {
                "Breathe out · Step away"
            }
            .to_string(),
        )
    } else {
        (
            "20-20-20 Eye Care".to_string(),
            "Rest Your Eyes".to_string(),
            "Look 20 ft away · Blink slowly".to_string(),
            if is_inhale {
                "Breathe in · Relax eyes"
            } else {
                "Breathe out · Look far"
            }
            .to_string(),
        )
    };

    let capsule_text = match (zh, is_long) {
        (true, true) => format!("{}s 后长休", remaining_sec),
        (true, false) => format!("{}s 后短休", remaining_sec),
        (false, true) => format!("{}s · Long break", remaining_sec),
        (false, false) => format!("{}s · Eye break", remaining_sec),
    };

    let can_postpone = matches!(
        snap.phase,
        Phase::Preview {
            can_postpone: true,
            ..
        }
    );
    let skip_hold_ms = snap.skip_hold_ms.max(1);
    let today_skipped = snap.stats.short_skipped + snap.stats.long_skipped;
    let skip_hold_text = if skip_hold_ms > SKIP_HOLD_TIERS_MS[0] {
        let secs = (skip_hold_ms + 500) / 1000;
        if zh {
            format!("长按 {} 秒跳过", secs)
        } else {
            format!("Hold {}s to skip", secs)
        }
    } else if zh {
        "长按跳过".to_string()
    } else {
        "Hold to skip".to_string()
    };
    let skip_holding_text = match (zh, today_skipped) {
        (true, 0) => "继续按住…".to_string(),
        (true, n) => format!("继续按住… · 今日已跳过 {} 次", n),
        (false, 0) => "Keep holding…".to_string(),
        (false, 1) => "Keep holding… · 1 skip today".to_string(),
        (false, n) => format!("Keep holding… · {} skips today", n),
    };

    SystemOverlayPayload {
        enabled,
        phase_type: phase_type.to_string(),
        break_kind: break_kind.to_string(),
        blink_seq,
        remaining_sec,
        total_sec,
        elapsed_sec,
        trial,
        dim_opacity: snap.config.dim_opacity,
        vignette_intensity: snap.config.vignette_intensity,
        badge_text,
        title_text,
        subtitle_text,
        breath_text,
        extend_text: "+1m".to_string(),
        skip_hold_text,
        skip_holding_text,
        skip_trial_text: if zh { "跳过" } else { "Skip" }.to_string(),
        skip_hold_ms,
        show_capsule: snap.config.show_capsule,
        capsule_text,
        capsule_rest_now_text: if zh { "立即休息" } else { "Rest now" }.to_string(),
        capsule_postpone_text: if !can_postpone {
            ""
        } else if zh {
            "推迟一下"
        } else {
            "Later"
        }
        .to_string(),
        // The shade "Skip" action only exists on the full status card.
        skip_hint_text: if !snap.config.mobile_status_card {
            ""
        } else if zh {
            "也可下拉通知栏跳过"
        } else {
            "You can also skip from the notification shade"
        }
        .to_string(),
    }
}

pub fn build_break_notification_payload(
    snap: &AppSnapshot,
    kind: BreakKind,
) -> BreakNotificationPayload {
    let zh = is_zh_language(&snap.config.language);
    let is_long = kind == BreakKind::Long;

    let (title, body) = if zh {
        if is_long {
            (
                "久坐长休时间到（5 分钟）".to_string(),
                "站起来活动肩颈、喝口水；点击进入全屏暗幕休息".to_string(),
            )
        } else {
            (
                "20-20-20 护眼时间到（20 秒）".to_string(),
                "请向 6 米外远眺并缓慢眨眼；点击进入护眼暗幕".to_string(),
            )
        }
    } else if is_long {
        (
            "Time for a 5-min Movement Break".to_string(),
            "Stand up, stretch your shoulders, and hydrate. Tap for break view.".to_string(),
        )
    } else {
        (
            "20-20-20 Eye Break (20s)".to_string(),
            "Look 20 feet away and blink slowly. Tap for break view.".to_string(),
        )
    };

    let duration_sec = match &snap.phase {
        Phase::Resting { total_sec, .. } => *total_sec,
        _ => {
            if is_long {
                snap.config.long_break_duration_sec
            } else {
                snap.config.short_break_duration_sec
            }
        }
    };

    BreakNotificationPayload {
        break_kind: match kind {
            BreakKind::Short => "short",
            BreakKind::Long => "long",
        }
        .to_string(),
        duration_sec,
        title,
        body,
        sound_enabled: snap.config.sound_enabled,
        action_skip_label: if zh { "跳过" } else { "Skip" }.to_string(),
    }
}

pub fn build_scheduled_reminders(
    lang_pref: &str,
    sound_enabled: bool,
    items: &[ScheduledReminder],
) -> Vec<ScheduledReminderPayload> {
    let zh = is_zh_language(lang_pref);
    items
        .iter()
        .map(|item| {
            let is_long = item.kind == BreakKind::Long;
            let (title, body) = if zh {
                if is_long {
                    (
                        "久坐长休时间到（5 分钟）".to_string(),
                        "站起来活动肩颈、喝口水".to_string(),
                    )
                } else {
                    (
                        "20-20-20 护眼时间到（20 秒）".to_string(),
                        "向 6 米外远眺并缓慢深眨眼".to_string(),
                    )
                }
            } else if is_long {
                (
                    "Time for a 5-min Movement Break".to_string(),
                    "Stand up, stretch, and hydrate".to_string(),
                )
            } else {
                (
                    "20-20-20 Eye Break (20s)".to_string(),
                    "Look 20 feet away and blink slowly".to_string(),
                )
            };

            ScheduledReminderPayload {
                trigger_at_epoch_ms: item.trigger_at_epoch_ms,
                kind: match item.kind {
                    BreakKind::Short => "short",
                    BreakKind::Long => "long",
                }
                .to_string(),
                duration_sec: item.duration_sec,
                title,
                body,
                sound_enabled,
            }
        })
        .collect()
}
