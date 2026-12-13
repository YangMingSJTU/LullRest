export type ResolvedLang = "zh" | "en";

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
  skipGuardHint: string;
  extendOneMin: string;
  strictModeHint: string;
  // Capsule (strict scientific cadence, no snooze)
  capsuleShortLabel: (sec: number) => string;
  capsuleLongLabel: (sec: number) => string;
  capsuleRestNow: string;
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
  dimPureBlack: string;
  labelBlinkEnabled: string;
  labelShowCapsule: string;
  labelFullscreenDnd: string;
  labelIdleAutoReset: string;
  labelStrictMode: string;
  labelSoundEnabled: string;
  soundTestBtn: string;
  labelAutostart: string;
  labelLanguage: string;
  labelTheme: string;
  optSystem: string;
  optLight: string;
  optDark: string;
  // Shortcuts (max 3 keys, customizable pause)
  shortcutPause: string;
  shortcutEsc: string;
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
  skipGuardHint: "保护中",
  extendOneMin: "+1m",
  strictModeHint: "严格模式",
  capsuleShortLabel: (sec) => `${sec}s 后短休`,
  capsuleLongLabel: (sec) => `${sec}s 后长休`,
  capsuleRestNow: "立即休息",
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
  dimPureBlack: "纯黑",
  labelBlinkEnabled: "眨眼暗角提示",
  labelShowCapsule: "休息前预告胶囊",
  labelFullscreenDnd: "全屏自动免打扰",
  labelIdleAutoReset: "离开自动暂停重置",
  labelStrictMode: "严格模式（禁止跳过）",
  labelSoundEnabled: "结束轻提示音",
  soundTestBtn: "试听",
  labelAutostart: "开机自动启动",
  labelLanguage: "语言",
  labelTheme: "外观",
  optSystem: "跟随系统",
  optLight: "浅色",
  optDark: "深色",
  shortcutPause: "暂停 / 继续",
  shortcutEsc: "退出休息",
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
  skipGuardHint: "Guard",
  extendOneMin: "+1m",
  strictModeHint: "Strict mode",
  capsuleShortLabel: (sec) => `${sec}s · Eye break`,
  capsuleLongLabel: (sec) => `${sec}s · Long break`,
  capsuleRestNow: "Rest now",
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
  dimPureBlack: "Pure Black",
  labelBlinkEnabled: "Blink vignette cue",
  labelShowCapsule: "Pre-break capsule",
  labelFullscreenDnd: "Fullscreen auto-pause",
  labelIdleAutoReset: "Auto-reset when away",
  labelStrictMode: "Strict mode (no skip)",
  labelSoundEnabled: "Soft end chime",
  soundTestBtn: "Test",
  labelAutostart: "Launch at startup",
  labelLanguage: "Language",
  labelTheme: "Appearance",
  optSystem: "System",
  optLight: "Light",
  optDark: "Dark",
  shortcutPause: "Pause / Resume",
  shortcutEsc: "Dismiss break",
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
  aboutGithub: "GitHub Repository",
  aboutFeedback: "Feedback & Issues",
  aboutLicenseFooter: "© YangMingSJTU · Open Source under MIT",
  navDebug: "Debug",
};

export function getMessages(lang: ResolvedLang): Messages {
  return lang === "zh" ? zh : en;
}
