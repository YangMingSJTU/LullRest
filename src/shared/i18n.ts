export type ResolvedLang = "zh" | "en";

/** Baseline hold-to-skip duration; longer holds are spelled out in the button hint. */
const DEFAULT_HOLD_MS = 1500;

/** Capsule countdown: `15s` under a minute, `1:42` once a postponed break is pending. */
function formatCapsuleTime(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  if (safe < 60) return `${safe}s`;
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, "0")}`;
}

export function resolveLanguage(pref: string): ResolvedLang {
  if (pref === "zh") return "zh";
  if (pref === "en") return "en";
  const nav = (navigator.language || "zh").toLowerCase();
  return nav.startsWith("zh") ? "zh" : "en";
}

export interface Messages {
  appName: string;
  settingsTitle: string;
  navFocus: string;
  navAbout: string;
  statusActive: string;
  statusPaused: string;
  statusFullscreenDnd: string;
  statusSystemDnd: string;
  statusIdlePaused: string;
  monitorsShort: (n: number) => string;
  nextShortBreak: string;
  nextLongBreak: string;
  nextBlink: string;
  rhythmTitle: string;
  // Overlay (concise, calm)
  shortRestBadge: string;
  shortRestTitle: string;
  shortRestSubtitle: string;
  longRestBadge: string;
  longRestTitle: string;
  longRestSubtitle: string;
  breathInhaleShort: string;
  breathExhaleShort: string;
  breathInhaleLong: string;
  breathExhaleLong: string;
  skipBtn: string;
  skipHoldHint: (holdMs: number) => string;
  skipHolding: (todaySkipped: number) => string;
  extendOneMin: string;
  // Capsule (strict scientific cadence, no snooze)
  capsuleShortLabel: (sec: number) => string;
  capsuleLongLabel: (sec: number) => string;
  capsuleRestNow: string;
  capsulePostpone: string;
  // Main view actions
  btnRestNow: string;
  btnPause: string;
  btnResume: string;
  btnResetTitle: string;
  // Preview tiles (in Settings)
  groupPreview: string;
  btnTestBlink: string;
  btnTestPreview: string;
  btnTestShort: string;
  btnTestLong: string;
  // Today stats (Bento hierarchy)
  statFocusTime: string;
  statShortDone: string;
  statLongDone: string;
  statBlinks: string;
  statUnitCount: string;
  statTodayBadge: string;
  statRestedSec: (sec: number) => string;
  statRestedMin: (min: number) => string;
  // Settings groups & controls
  groupDimming: string;
  groupReminder: string;
  groupGeneral: string;
  groupShortcuts: string;
  groupMobileSafeguard: string;
  dimPureBlack: string;
  labelBlinkEnabled: string;
  labelShowCapsule: string;
  labelFullscreenDnd: string;
  labelSystemDnd: string;
  labelIdleAutoReset: string;
  labelScreenOffReset: string;
  labelMobileOverlay: string;
  descMobileOverlay: string;
  labelMobileStatusCard: string;
  descMobileStatusCard: string;
  labelSoundEnabled: string;
  soundTestBtn: string;
  labelAutostart: string;
  labelLanguage: string;
  labelTheme: string;
  optSystem: string;
  optLight: string;
  optDark: string;
  // Mobile permissions & onboarding
  permBannerTitle: string;
  permBannerNotif: string;
  permBannerBattery: string;
  permBannerOverlay: string;
  permBannerFix: string;
  permNotif: string;
  permOverlay: string;
  permBattery: string;
  permReady: string;
  permGrant: string;
  onbStepLabel: (step: number, total: number) => string;
  onbWelcomeTitle: string;
  onbWelcomeSubtitle: string;
  onbBlinkNote: string;
  onbShortNote: string;
  onbLongNote: string;
  onbNextBtn: string;
  onbPermsTitle: string;
  onbPermsSubtitle: string;
  onbRequiredTag: string;
  onbReadyProgress: (ready: number, total: number) => string;
  onbPermNotifTitle: string;
  onbPermNotifDesc: string;
  onbPermBatteryTitle: string;
  onbPermBatteryDesc: string;
  onbPermOverlayTitle: string;
  onbPermOverlayDesc: string;
  onbBackBtn: string;
  onbStartBtn: string;
  onbRemainingHint: (n: number) => string;
  onbAllReadyHint: string;
  oemLockTitle: string;
  oemLockBtn: string;
  oemAutostartBtn: string;
  // Shortcuts (max 3 keys, customizable pause)
  shortcutPause: string;
  shortcutEsc: string;
  shortcutEscBadge: string;
  shortcutRecordPrompt: string;
  shortcutNeedMod: string;
  shortcutTooMany: string;
  shortcutUnsupported: string;
  shortcutUnavailable: string;
  shortcutResetDefault: string;
  // Tray menu
  trayOpenApp: string;
  traySettings: string;
  trayQuit: string;
  trayClickToPause: string;
  trayClickToResume: string;
  trayRestNow: string;
  trayReset: string;
  trayRestingShort: string;
  trayRestingLong: string;
  trayPreviewShort: string;
  trayPreviewLong: string;
  // About
  aboutSlogan: string;
  aboutRhythmBlinkVal: string;
  aboutRhythmBlinkLabel: string;
  aboutRhythmBlinkNote: string;
  aboutRhythmShortVal: string;
  aboutRhythmShortLabel: string;
  aboutRhythmShortNote: string;
  aboutRhythmLongVal: string;
  aboutRhythmLongLabel: string;
  aboutRhythmLongNote: string;
  aboutCheckUpdate: string;
  aboutChecking: string;
  aboutUpToDate: string;
  aboutUpdateAvailable: (ver: string) => string;
  aboutUpdateCheckFailed: string;
  aboutUpdateNow: string;
  aboutDownloadApk: string;
  aboutDownloading: (pct: number | null) => string;
  aboutInstallRestart: string;
  aboutInstalling: string;
  aboutInstallAfterBreak: string;
  aboutUpdateFailed: string;
  aboutRetry: string;
  aboutBrowserDownload: string;
  aboutWhatsNew: string;
  updatedNotice: (ver: string) => string;
  updatedNoticeView: string;
  trayUpdateAvailable: (ver: string) => string;
  aboutGithub: string;
  aboutFeedback: string;
  aboutLicenseFooter: string;
  navDebug: string;
}

const zh: Messages = {
  appName: "轻息",
  settingsTitle: "设置",
  navFocus: "专注",
  navAbout: "关于",
  statusActive: "守护中",
  statusPaused: "已暂停",
  statusFullscreenDnd: "全屏免打扰",
  statusSystemDnd: "系统勿扰",
  statusIdlePaused: "离开暂停",
  monitorsShort: (n) => `${n} 屏同步`,
  nextShortBreak: "护眼短休",
  nextLongBreak: "久坐长休",
  nextBlink: "眨眼",
  rhythmTitle: "本轮节律",
  shortRestBadge: "20-20-20 护眼",
  shortRestTitle: "让眼睛歇一歇",
  shortRestSubtitle: "远眺 6 米外 · 缓慢深眨眼",
  longRestBadge: "久坐舒展",
  longRestTitle: "站起来活动一下",
  longRestSubtitle: "起身走动 · 舒展肩颈 · 喝口水",
  breathInhaleShort: "缓慢吸气 · 放松眼周",
  breathExhaleShort: "轻柔呼气 · 远眺六米",
  breathInhaleLong: "深吸气 · 舒展双肩",
  breathExhaleLong: "轻呼气 · 起身走动",
  skipBtn: "跳过",
  skipHoldHint: (holdMs) =>
    holdMs > DEFAULT_HOLD_MS ? `长按 ${Math.round(holdMs / 1000)} 秒跳过` : "长按跳过",
  skipHolding: (n) => (n > 0 ? `继续按住… · 今日已跳过 ${n} 次` : "继续按住…"),
  extendOneMin: "+1m",
  capsuleShortLabel: (sec) => `${formatCapsuleTime(sec)} 后短休`,
  capsuleLongLabel: (sec) => `${formatCapsuleTime(sec)} 后长休`,
  capsuleRestNow: "立即休息",
  capsulePostpone: "推迟一下",
  btnRestNow: "立即休息",
  btnPause: "暂停",
  btnResume: "继续",
  btnResetTitle: "重置本轮计时",
  groupPreview: "效果试看",
  btnTestBlink: "眨眼",
  btnTestPreview: "预告",
  btnTestShort: "短休",
  btnTestLong: "长休",
  statFocusTime: "今日用眼",
  statShortDone: "护眼",
  statLongDone: "长休",
  statBlinks: "眨眼",
  statUnitCount: "次",
  statTodayBadge: "今日",
  statRestedSec: (sec) => `已休 ${sec}s`,
  statRestedMin: (min) => `已休 ${min}m`,
  groupDimming: "暗幕深度",
  groupReminder: "护眼与防打扰",
  groupGeneral: "通用",
  groupShortcuts: "快捷键",
  groupMobileSafeguard: "后台运行保障",
  dimPureBlack: "纯黑",
  labelBlinkEnabled: "眨眼暗角提示",
  labelShowCapsule: "休息前预告胶囊",
  labelFullscreenDnd: "全屏自动免打扰",
  labelSystemDnd: "跟随系统勿扰模式",
  labelIdleAutoReset: "离开自动暂停重置",
  labelScreenOffReset: "息屏自动暂停重置",
  labelMobileOverlay: "跨应用悬浮暗幕",
  descMobileOverlay: "在其他应用上方呈现轻息边缘暗角与暗幕",
  labelMobileStatusCard: "通知栏状态卡片",
  descMobileStatusCard: "关闭后仅保留一条折叠的静默通知（Android 14+ 可直接划掉），后台提醒不受影响",
  labelSoundEnabled: "结束轻提示音",
  soundTestBtn: "试听",
  labelAutostart: "开机自动启动",
  labelLanguage: "语言",
  labelTheme: "外观",
  optSystem: "跟随系统",
  optLight: "浅色",
  optDark: "深色",
  permBannerTitle: "待开启后台保障以准时提醒",
  permBannerNotif: "通知权限被关闭，实时胶囊与休息提醒将无法送达",
  permBannerBattery: "未加入后台防清理白名单，切后台后计时易被系统中断",
  permBannerOverlay: "悬浮窗权限已关闭，离开应用后无法呈现边缘暗幕",
  permBannerFix: "前往开启",
  permNotif: "通知提醒权限",
  permOverlay: "悬浮窗显示权限",
  permBattery: "忽略电池优化（防杀后台）",
  permReady: "已开启",
  permGrant: "去授权",
  onbStepLabel: (step, total) => `${step} / ${total}`,
  onbWelcomeTitle: "像呼吸一样自然的护眼节律",
  onbWelcomeSubtitle: "柔和暗幕与科学节律在后台安静守护，无震动打扰，也不堆叠无用通知。",
  onbBlinkNote: "每 3 分钟 · 边缘轻暗唤眨眼（永不发通知）",
  onbShortNote: "每 20 分钟 · 远眺放松 20 秒",
  onbLongNote: "每 60 分钟 · 起身舒展 5 分钟",
  onbNextBtn: "继续设置权限",
  onbPermsTitle: "开启 3 项核心权限即可出发",
  onbPermsSubtitle: "缺一不可：用于静默通知栏控制、后台稳态计时以及跨应用轻柔暗幕。",
  onbRequiredTag: "必选",
  onbReadyProgress: (ready, total) => `已就绪 ${ready} / ${total}`,
  onbPermNotifTitle: "通知权限（常驻控制卡）",
  onbPermNotifDesc: "顶部仅留安静圆环；下拉点击卡片可暂停，提醒到期即毁，眨眼不发通知。",
  onbPermBatteryTitle: "后台防清理（忽略电池优化）",
  onbPermBatteryDesc: "防止后台驻留期间被系统挂起，确保每轮 20 分钟护眼准时抵达。",
  onbPermOverlayTitle: "跨应用显示（悬浮暗幕）",
  onbPermOverlayDesc: "在其他应用上方呈现轻柔暗幕；眨眼与预告全触控透传，不打断操作。",
  onbBackBtn: "上一步",
  onbStartBtn: "开始护眼守护",
  onbRemainingHint: (n) => `还差 ${n} 项必选权限，全部开启后即可开始`,
  onbAllReadyHint: "3 项权限已全部就绪，可以开启今日守护",
  oemLockTitle: "防一键清理（多任务锁卡 + 自启动）",
  oemLockBtn: "自启动设置",
  oemAutostartBtn: "前往设置",
  shortcutPause: "暂停 / 继续",
  shortcutEsc: "退出休息",
  shortcutEscBadge: "长按 Esc 1.5s",
  shortcutRecordPrompt: "按下快捷键（最多3键）…",
  shortcutNeedMod: "需包含修饰键（Ctrl / Alt / Shift）",
  shortcutTooMany: "最多支持 3 个按键",
  shortcutUnsupported: "仅支持字母、数字或 F1-F12",
  shortcutUnavailable: "该快捷键已被占用或不可用",
  shortcutResetDefault: "恢复默认",
  trayOpenApp: "打开轻息",
  traySettings: "偏好设置",
  trayQuit: "退出轻息",
  trayClickToPause: "点击暂停",
  trayClickToResume: "点击恢复",
  trayRestNow: "立即休息",
  trayReset: "重置计时",
  trayRestingShort: "护眼短休中",
  trayRestingLong: "久坐长休中",
  trayPreviewShort: "即将短休",
  trayPreviewLong: "即将长休",
  aboutSlogan: "像呼吸一样自然的科学护眼与久坐提醒",
  aboutRhythmBlinkVal: "3m",
  aboutRhythmBlinkLabel: "眨眼轻暗",
  aboutRhythmBlinkNote: "缓解盯屏泪膜蒸发",
  aboutRhythmShortVal: "20m · 20s",
  aboutRhythmShortLabel: "20-20-20 护眼",
  aboutRhythmShortNote: "远眺放松睫状肌",
  aboutRhythmLongVal: "60m · 5m",
  aboutRhythmLongLabel: "久坐舒展",
  aboutRhythmLongNote: "起身改善代谢疲劳",
  aboutCheckUpdate: "检查更新",
  aboutChecking: "检查中…",
  aboutUpToDate: "已是最新版本",
  aboutUpdateAvailable: (ver) => `发现新版本 ${ver}`,
  aboutUpdateCheckFailed: "检查失败 · 前往查看",
  aboutUpdateNow: "立即更新",
  aboutDownloadApk: "下载更新",
  aboutDownloading: (pct) => (pct === null ? "下载中…" : `下载中 ${pct}%`),
  aboutInstallRestart: "安装并重启",
  aboutInstalling: "正在安装…",
  aboutInstallAfterBreak: "休息结束后可安装",
  aboutUpdateFailed: "更新失败",
  aboutRetry: "重试",
  aboutBrowserDownload: "浏览器下载",
  aboutWhatsNew: "更新内容",
  updatedNotice: (ver) => `已更新到 v${ver}`,
  updatedNoticeView: "查看更新内容",
  trayUpdateAvailable: (ver) => `新版本 v${ver}`,
  aboutGithub: "GitHub 项目主页",
  aboutFeedback: "问题反馈与建议",
  aboutLicenseFooter: "© YangMingSJTU · 基于 MIT 协议开源",
  navDebug: "调试",
};

const en: Messages = {
  appName: "LullRest",
  settingsTitle: "Settings",
  navFocus: "Focus",
  navAbout: "About",
  statusActive: "Active",
  statusPaused: "Paused",
  statusFullscreenDnd: "Fullscreen DND",
  statusSystemDnd: "Do Not Disturb",
  statusIdlePaused: "Idle Paused",
  monitorsShort: (n) => `${n} displays`,
  nextShortBreak: "Eye Break",
  nextLongBreak: "Long Break",
  nextBlink: "Blink",
  rhythmTitle: "Cycle",
  shortRestBadge: "20-20-20 Eye Care",
  shortRestTitle: "Rest Your Eyes",
  shortRestSubtitle: "Look 20 ft away · Blink slowly",
  longRestBadge: "Move & Stretch",
  longRestTitle: "Time to Stand Up",
  longRestSubtitle: "Step away · Roll shoulders · Hydrate",
  breathInhaleShort: "Breathe in · Relax eyes",
  breathExhaleShort: "Breathe out · Look far",
  breathInhaleLong: "Breathe in · Roll shoulders",
  breathExhaleLong: "Breathe out · Step away",
  skipBtn: "Skip",
  skipHoldHint: (holdMs) =>
    holdMs > DEFAULT_HOLD_MS ? `Hold ${Math.round(holdMs / 1000)}s to skip` : "Hold to skip",
  skipHolding: (n) =>
    n > 0 ? `Keep holding… · ${n} skip${n === 1 ? "" : "s"} today` : "Keep holding…",
  extendOneMin: "+1m",
  capsuleShortLabel: (sec) => `${formatCapsuleTime(sec)} · Eye break`,
  capsuleLongLabel: (sec) => `${formatCapsuleTime(sec)} · Long break`,
  capsuleRestNow: "Rest now",
  capsulePostpone: "Later",
  btnRestNow: "Rest now",
  btnPause: "Pause",
  btnResume: "Resume",
  btnResetTitle: "Reset cycle timer",
  groupPreview: "Preview",
  btnTestBlink: "Blink",
  btnTestPreview: "Capsule",
  btnTestShort: "Short",
  btnTestLong: "Long",
  statFocusTime: "Screen Time",
  statShortDone: "Eye",
  statLongDone: "Stand",
  statBlinks: "Blinks",
  statUnitCount: "",
  statTodayBadge: "Today",
  statRestedSec: (sec) => `Rested ${sec}s`,
  statRestedMin: (min) => `Rested ${min}m`,
  groupDimming: "Dimming",
  groupReminder: "Care & Focus",
  groupGeneral: "General",
  groupShortcuts: "Shortcuts",
  groupMobileSafeguard: "Background Reliability",
  dimPureBlack: "Pure Black",
  labelBlinkEnabled: "Blink vignette cue",
  labelShowCapsule: "Pre-break capsule",
  labelFullscreenDnd: "Fullscreen auto-pause",
  labelSystemDnd: "Sync system Do Not Disturb",
  labelIdleAutoReset: "Auto-reset when away",
  labelScreenOffReset: "Auto-reset when screen off",
  labelMobileOverlay: "Cross-app dimming overlay",
  descMobileOverlay: "Render subtle edge vignette & rest veil over other apps",
  labelMobileStatusCard: "Notification status card",
  descMobileStatusCard: "When off, only a collapsed silent notification remains (swipe away on Android 14+); reminders keep working",
  labelSoundEnabled: "Soft end chime",
  soundTestBtn: "Test",
  labelAutostart: "Launch at startup",
  labelLanguage: "Language",
  labelTheme: "Appearance",
  optSystem: "System",
  optLight: "Light",
  optDark: "Dark",
  permBannerTitle: "Grant background permissions for timely breaks",
  permBannerNotif: "Notifications disabled — live capsule and break alerts cannot appear",
  permBannerBattery: "Battery optimization active — background timers may be suspended",
  permBannerOverlay: "Display over apps disabled — cross-app dimming veil cannot show",
  permBannerFix: "Setup",
  permNotif: "Notifications",
  permOverlay: "Display over other apps",
  permBattery: "Ignore battery optimization",
  permReady: "Ready",
  permGrant: "Enable",
  onbStepLabel: (step, total) => `${step} / ${total}`,
  onbWelcomeTitle: "Eye care as natural as breathing",
  onbWelcomeSubtitle: "Gentle veils and science-backed cadence work quietly in the background — zero vibration, zero notification clutter.",
  onbBlinkNote: "Every 3 min · Subtle blink vignette (never notifies)",
  onbShortNote: "Every 20 min · Look 20 ft away for 20s",
  onbLongNote: "Every 60 min · Stand and stretch for 5 min",
  onbNextBtn: "Continue to Permissions",
  onbPermsTitle: "Enable 3 essential permissions",
  onbPermsSubtitle: "All 3 are required for quiet shade controls, reliable background timers, and cross-app dimming veils.",
  onbRequiredTag: "Required",
  onbReadyProgress: (ready, total) => `${ready} / ${total} Ready`,
  onbPermNotifTitle: "Notifications & Shade Card",
  onbPermNotifDesc: "Quiet status icon only; tap the shade card to pause anytime. Blink cues never notify.",
  onbPermBatteryTitle: "Background Protection",
  onbPermBatteryDesc: "Keeps timers active in the background so every 20-minute break arrives on time.",
  onbPermOverlayTitle: "Display Over Other Apps",
  onbPermOverlayDesc: "Shows gentle veils over other apps; blink and preview touches pass right through.",
  onbBackBtn: "Back",
  onbStartBtn: "Start Eye Care",
  onbRemainingHint: (n) => `${n} required permission${n > 1 ? "s" : ""} remaining to continue`,
  onbAllReadyHint: "All required permissions ready — let's begin",
  oemLockTitle: "Recents Lock & Autostart",
  oemLockBtn: "Autostart",
  oemAutostartBtn: "Open",
  shortcutPause: "Pause / Resume",
  shortcutEsc: "Dismiss break",
  shortcutEscBadge: "Hold Esc 1.5s",
  shortcutRecordPrompt: "Press keys (max 3)…",
  shortcutNeedMod: "Include a modifier (Ctrl / Alt / Shift)",
  shortcutTooMany: "Maximum 3 keys allowed",
  shortcutUnsupported: "Use letters, digits, or F1-F12",
  shortcutUnavailable: "Shortcut is already in use",
  shortcutResetDefault: "Reset",
  trayOpenApp: "Open LullRest",
  traySettings: "Settings",
  trayQuit: "Quit LullRest",
  trayClickToPause: "Click to pause",
  trayClickToResume: "Click to resume",
  trayRestNow: "Rest now",
  trayReset: "Reset",
  trayRestingShort: "Eye break",
  trayRestingLong: "Long break",
  trayPreviewShort: "Eye break soon",
  trayPreviewLong: "Long break soon",
  aboutSlogan: "Gentle, science-based eye care & movement breaks",
  aboutRhythmBlinkVal: "3m",
  aboutRhythmBlinkLabel: "Blink Cue",
  aboutRhythmBlinkNote: "Relieves tear evaporation",
  aboutRhythmShortVal: "20m · 20s",
  aboutRhythmShortLabel: "20-20-20 Eye Care",
  aboutRhythmShortNote: "Relaxes focus muscles",
  aboutRhythmLongVal: "60m · 5m",
  aboutRhythmLongLabel: "Move & Stretch",
  aboutRhythmLongNote: "Breaks prolonged sitting",
  aboutCheckUpdate: "Check for Updates",
  aboutChecking: "Checking…",
  aboutUpToDate: "Up to date",
  aboutUpdateAvailable: (ver) => `Update ${ver} available`,
  aboutUpdateCheckFailed: "Failed · Open Releases",
  aboutUpdateNow: "Update now",
  aboutDownloadApk: "Download update",
  aboutDownloading: (pct) => (pct === null ? "Downloading…" : `Downloading ${pct}%`),
  aboutInstallRestart: "Install & restart",
  aboutInstalling: "Installing…",
  aboutInstallAfterBreak: "Available after your break",
  aboutUpdateFailed: "Update failed",
  aboutRetry: "Retry",
  aboutBrowserDownload: "Download in browser",
  aboutWhatsNew: "What's new",
  updatedNotice: (ver) => `Updated to v${ver}`,
  updatedNoticeView: "What's new",
  trayUpdateAvailable: (ver) => `v${ver} available`,
  aboutGithub: "GitHub Repository",
  aboutFeedback: "Feedback & Issues",
  aboutLicenseFooter: "© YangMingSJTU · Open Source under MIT",
  navDebug: "Debug",
};

export function getMessages(lang: ResolvedLang): Messages {
  return lang === "zh" ? zh : en;
}

export function getOemKeepAliveInfo(
  manufacturer: string | undefined,
  lang: ResolvedLang,
): { isChineseOem: boolean; tip: string } {
  const m = (manufacturer || "").toLowerCase();
  const zhMode = lang === "zh";

  if (/xiaomi|redmi|poco/.test(m)) {
    return {
      isChineseOem: true,
      tip: zhMode
        ? "小米 / Redmi：进入系统多任务后长按「轻息」卡片点击小锁图标，并建议开启自启动。"
        : "Xiaomi / Redmi: Long-press LullRest in Recents to lock it, and allow Autostart.",
    };
  }
  if (/huawei/.test(m)) {
    return {
      isChineseOem: true,
      tip: zhMode
        ? "华为：上滑进入多任务后向下轻拉「轻息」卡片出现小锁，并在应用启动管理中改为手动允许。"
        : "Huawei: Pull down LullRest in Recents to lock it, and enable manual App Launch.",
    };
  }
  if (/honor/.test(m)) {
    return {
      isChineseOem: true,
      tip: zhMode
        ? "荣耀：进入多任务后向下轻拉「轻息」卡片加锁，并在应用启动管理中开启允许后台活动。"
        : "Honor: Pull down LullRest in Recents to lock it, and allow background launch.",
    };
  }
  if (/oppo|oneplus|realme/.test(m)) {
    return {
      isChineseOem: true,
      tip: zhMode
        ? "OPPO / 一加 / 真我：进入多任务点击「轻息」卡片右上角菜单选择「锁定」，并开启允许自启动。"
        : "OPPO / OnePlus / realme: Tap card menu in Recents -> Lock, and allow Autostart.",
    };
  }
  if (/vivo|iqoo/.test(m)) {
    return {
      isChineseOem: true,
      tip: zhMode
        ? "vivo / iQOO：进入多任务向下轻拉「轻息」卡片加锁，并在应用权限中允许后台高耗电与自启动。"
        : "vivo / iQOO: Pull down LullRest in Recents to lock it, and allow background power & autostart.",
    };
  }
  if (/samsung/.test(m)) {
    return {
      isChineseOem: false,
      tip: zhMode
        ? "三星：可在多任务中点击「轻息」图标选择「锁定此应用程序」，并在电池中设为不受限制。"
        : "Samsung: Tap app icon in Recents -> Keep open, and set Battery to Unrestricted.",
    };
  }
  return {
    isChineseOem: false,
    tip: zhMode
      ? "若遇后台被杀，可在系统多任务界面锁定「轻息」卡片，并检查应用详情中的后台运行权限。"
      : "If background timers stop, lock LullRest in Recents and check App Info background settings.",
  };
}
