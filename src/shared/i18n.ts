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
  back: string;
  statusActive: string;
  statusPaused: string;
  statusFullscreenDnd: string;
  statusIdlePaused: string;
  monitorsShort: (n: number) => string;
  nextShortBreak: string;
  nextLongBreak: string;
  nextBlink: string;
  // Overlay (concise, calm)
  shortRestBadge: string;
  shortRestTitle: string;
  shortRestSubtitle: string;
  longRestBadge: string;
  longRestTitle: string;
  longRestSubtitle: string;
  skipBtn: string;
  skipGuardHint: string;
  extendOneMin: string;
  strictModeHint: string;
  // Capsule
  capsuleShortLabel: (sec: number) => string;
  capsuleLongLabel: (sec: number) => string;
  capsuleSnooze: (min: number) => string;
  capsuleRestNow: string;
  // Main view actions
  btnRestNow: string;
  btnPause: string;
  btnResume: string;
  btnTestBlink: string;
  btnTestPreview: string;
  btnTestShort: string;
  btnTestLong: string;
  quickPreviewLabel: string;
  // Today stats
  statFocusTime: string;
  statShortDone: string;
  statLongDone: string;
  statBlinks: string;
  // Settings nav
  navFocus: string;
  navRhythm: string;
  navVisual: string;
  navGeneral: string;
  navShortcuts: string;
  // Settings groups
  groupReminder: string;
  groupExperience: string;
  groupGeneral: string;
  labelFullscreenDnd: string;
  labelIdleAutoReset: string;
  labelDimLevel: string;
  dimSoft: string;
  dimMedium: string;
  dimDeep: string;
  previewBtn: string;
  labelBlinkEnabled: string;
  labelShowCapsule: string;
  labelStrictMode: string;
  labelSoundEnabled: string;
  labelAutostart: string;
  labelLanguage: string;
  labelTheme: string;
  optSystem: string;
  optLight: string;
  optDark: string;
  // Tray menu
  trayOpenApp: string;
  traySettings: string;
  trayQuit: string;
  trayClickToPause: string;
  trayClickToResume: string;
  trayRestingShort: string;
  trayRestingLong: string;
  trayPreviewShort: string;
  trayPreviewLong: string;
  // Shortcuts
  shortcutBlink: string;
  shortcutShort: string;
  shortcutLong: string;
  shortcutPreview: string;
  shortcutSnooze: string;
  shortcutPause: string;
  shortcutEsc: string;
}

const zh: Messages = {
  appName: "轻息",
  settingsTitle: "设置",
  back: "返回",
  statusActive: "守护中",
  statusPaused: "已暂停",
  statusFullscreenDnd: "全屏免打扰",
  statusIdlePaused: "离开暂停",
  monitorsShort: (n) => `${n} 屏同步`,
  nextShortBreak: "护眼短休",
  nextLongBreak: "久坐长休",
  nextBlink: "眨眼",
  shortRestBadge: "20-20-20 护眼",
  shortRestTitle: "让眼睛歇一歇",
  shortRestSubtitle: "远眺 6 米外 · 缓慢深眨眼",
  longRestBadge: "久坐舒展",
  longRestTitle: "站起来活动一下",
  longRestSubtitle: "起身走动 · 舒展肩颈 · 喝口水",
  skipBtn: "跳过",
  skipGuardHint: "保护中",
  extendOneMin: "+1m",
  strictModeHint: "严格模式",
  capsuleShortLabel: (sec) => `${sec}s 后护眼短休`,
  capsuleLongLabel: (sec) => `${sec}s 后久坐长休`,
  capsuleSnooze: (min) => `推迟 ${min}m`,
  capsuleRestNow: "立即休息",
  btnRestNow: "立即休息",
  btnPause: "暂停",
  btnResume: "继续",
  btnTestBlink: "眨眼",
  btnTestPreview: "预告",
  btnTestShort: "短休",
  btnTestLong: "长休",
  quickPreviewLabel: "即时触发",
  statFocusTime: "今日用眼",
  statShortDone: "护眼完成",
  statLongDone: "起身完成",
  statBlinks: "眨眼轻暗",
  navFocus: "专注",
  navRhythm: "节律",
  navVisual: "暗幕与预告",
  navGeneral: "通用与音效",
  navShortcuts: "快捷键",
  groupReminder: "提醒与防打扰",
  groupExperience: "暗幕与提示",
  groupGeneral: "通用",
  labelFullscreenDnd: "全屏应用自动免打扰",
  labelIdleAutoReset: "离开电脑自动暂停并重置",
  labelDimLevel: "暗幕深度",
  dimSoft: "轻柔",
  dimMedium: "标准",
  dimDeep: "深沉",
  previewBtn: "试看",
  labelBlinkEnabled: "眨眼暗角提示",
  labelShowCapsule: "休息前预告胶囊",
  labelStrictMode: "严格模式（禁止跳过）",
  labelSoundEnabled: "结束轻提示音",
  labelAutostart: "开机自动启动",
  labelLanguage: "语言",
  labelTheme: "外观",
  optSystem: "跟随系统",
  optLight: "浅色",
  optDark: "深色",
  trayOpenApp: "打开轻息",
  traySettings: "设置",
  trayQuit: "退出轻息",
  trayClickToPause: "点击暂停",
  trayClickToResume: "已暂停 · 点击恢复",
  trayRestingShort: "护眼短休中",
  trayRestingLong: "久坐长休中",
  trayPreviewShort: "即将护眼短休",
  trayPreviewLong: "即将久坐长休",
  shortcutBlink: "眨眼暗角",
  shortcutShort: "护眼短休",
  shortcutLong: "久坐长休",
  shortcutPreview: "15s 休息预告",
  shortcutSnooze: "推迟休息",
  shortcutPause: "暂停 / 继续",
  shortcutEsc: "退出休息",
};

const en: Messages = {
  appName: "LullRest",
  settingsTitle: "Settings",
  back: "Back",
  statusActive: "Active",
  statusPaused: "Paused",
  statusFullscreenDnd: "Fullscreen DND",
  statusIdlePaused: "Idle Paused",
  monitorsShort: (n) => `${n} display${n > 1 ? "s" : ""}`,
  nextShortBreak: "Eye Break",
  nextLongBreak: "Stand-Up Break",
  nextBlink: "Blink",
  shortRestBadge: "20-20-20 Eye Care",
  shortRestTitle: "Rest Your Eyes",
  shortRestSubtitle: "Look 20 ft away · Blink slowly",
  longRestBadge: "Move & Stretch",
  longRestTitle: "Time to Stand Up",
  longRestSubtitle: "Step away · Roll shoulders · Hydrate",
  skipBtn: "Skip",
  skipGuardHint: "Guard",
  extendOneMin: "+1m",
  strictModeHint: "Strict mode",
  capsuleShortLabel: (sec) => `Eye break in ${sec}s`,
  capsuleLongLabel: (sec) => `Long break in ${sec}s`,
  capsuleSnooze: (min) => `Snooze ${min}m`,
  capsuleRestNow: "Rest now",
  btnRestNow: "Rest now",
  btnPause: "Pause",
  btnResume: "Resume",
  btnTestBlink: "Blink",
  btnTestPreview: "Preview",
  btnTestShort: "Short",
  btnTestLong: "Long",
  quickPreviewLabel: "Trigger",
  statFocusTime: "Screen Time",
  statShortDone: "Eye Breaks",
  statLongDone: "Long Breaks",
  statBlinks: "Blinks",
  navFocus: "Focus",
  navRhythm: "Rhythm",
  navVisual: "Dimming",
  navGeneral: "General",
  navShortcuts: "Shortcuts",
  groupReminder: "Reminders & DND",
  groupExperience: "Dimming & Cues",
  groupGeneral: "General",
  labelFullscreenDnd: "Auto-pause during fullscreen apps",
  labelIdleAutoReset: "Auto-pause & reset when away",
  labelDimLevel: "Screen darkness",
  dimSoft: "Soft",
  dimMedium: "Balanced",
  dimDeep: "Deep",
  previewBtn: "Preview",
  labelBlinkEnabled: "Blink vignette cue",
  labelShowCapsule: "Pre-break snooze capsule",
  labelStrictMode: "Strict mode (no skip)",
  labelSoundEnabled: "Soft end chime",
  labelAutostart: "Launch at startup",
  labelLanguage: "Language",
  labelTheme: "Appearance",
  optSystem: "System",
  optLight: "Light",
  optDark: "Dark",
  trayOpenApp: "Open LullRest",
  traySettings: "Settings",
  trayQuit: "Quit LullRest",
  trayClickToPause: "Click to pause",
  trayClickToResume: "Paused · Click to resume",
  trayRestingShort: "Eye break active",
  trayRestingLong: "Long break active",
  trayPreviewShort: "Eye break soon",
  trayPreviewLong: "Long break soon",
  shortcutBlink: "Blink vignette",
  shortcutShort: "20-20-20 break",
  shortcutLong: "Long break",
  shortcutPreview: "15s preview",
  shortcutSnooze: "Snooze break",
  shortcutPause: "Pause / resume",
  shortcutEsc: "Dismiss break",
};

export function getMessages(lang: ResolvedLang): Messages {
  return lang === "zh" ? zh : en;
}
