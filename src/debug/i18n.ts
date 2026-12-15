import { ResolvedLang } from "../shared/i18n";
import { GlobalStatus } from "../shared/types";

export interface DebugMessages {
  fastForwardBreak: string;
  fastForwardBlink: string;
  openDataDir: string;
  exit: string;
  runtimeTitle: string;
  sensorsTitle: string;
  hotkeysTitle: string;
  logsTitle: string;
  labelStatus: string;
  labelNextBreak: string;
  labelNextBlink: string;
  labelFullscreen: string;
  labelIdle: string;
  labelForeground: string;
  breakShort: string;
  breakLong: string;
  fsActive: string;
  fsOff: string;
  lockedTag: string;
  hotkeyLegend: string;
  copy: string;
  copied: string;
  clear: string;
  emptyLogs: string;
  statusLabels: Record<GlobalStatus, string>;
}

const zh: DebugMessages = {
  fastForwardBreak: "20s 后休息",
  fastForwardBlink: "5s 后眨眼",
  openDataDir: "数据目录",
  exit: "退出调试",
  runtimeTitle: "运行状态",
  sensorsTitle: "系统检测",
  hotkeysTitle: "临时热键",
  logsTitle: "状态日志",
  labelStatus: "当前状态",
  labelNextBreak: "下次休息",
  labelNextBlink: "下次眨眼",
  labelFullscreen: "全屏检测",
  labelIdle: "无操作",
  labelForeground: "前台窗口",
  breakShort: "短休",
  breakLong: "长休",
  fsActive: "触发中",
  fsOff: "未触发",
  lockedTag: "已锁屏",
  hotkeyLegend: "1 眨眼 · 2 短休 · 3 长休 · 4 预告",
  copy: "复制",
  copied: "已复制",
  clear: "清空",
  emptyLogs: "暂无状态变更记录",
  statusLabels: {
    active: "守护中",
    paused: "已暂停",
    fullscreenDnd: "全屏免打扰",
    systemDnd: "系统勿扰",
    idlePaused: "离开暂停",
    preview: "预告中",
    resting: "休息中",
  },
};

const en: DebugMessages = {
  fastForwardBreak: "Break in 20s",
  fastForwardBlink: "Blink in 5s",
  openDataDir: "Data Folder",
  exit: "Exit Debug",
  runtimeTitle: "Runtime",
  sensorsTitle: "Sensors",
  hotkeysTitle: "Debug Hotkeys",
  logsTitle: "Transition Log",
  labelStatus: "Status",
  labelNextBreak: "Next Break",
  labelNextBlink: "Next Blink",
  labelFullscreen: "Fullscreen",
  labelIdle: "Idle Time",
  labelForeground: "Foreground",
  breakShort: "Short",
  breakLong: "Long",
  fsActive: "Active",
  fsOff: "Off",
  lockedTag: "Locked",
  hotkeyLegend: "1 Blink · 2 Short · 3 Long · 4 Preview",
  copy: "Copy",
  copied: "Copied",
  clear: "Clear",
  emptyLogs: "No transitions yet.",
  statusLabels: {
    active: "Active",
    paused: "Paused",
    fullscreenDnd: "Fullscreen DND",
    systemDnd: "Do Not Disturb",
    idlePaused: "Idle Paused",
    preview: "Preview",
    resting: "Resting",
  },
};

const REASON_LABELS: Record<string, { zh: string; en: string }> = {
  idle_detected: { zh: "检测到离开，暂停计时", en: "Idle detected" },
  idle_resumed: { zh: "回到桌面，恢复计时", en: "Activity resumed" },
  screen_locked: { zh: "检测到锁屏，立即暂停", en: "Screen locked" },
  fullscreen_detected: { zh: "进入全屏，开启免打扰", en: "Fullscreen detected" },
  fullscreen_exited: { zh: "退出全屏，恢复守护", en: "Fullscreen exited" },
  system_dnd_detected: { zh: "系统勿扰中，暂停提醒", en: "System DND active" },
  system_dnd_exited: { zh: "系统勿扰关闭，恢复守护", en: "System DND exited" },
  screen_off_reconcile_reset: { zh: "息屏恢复重置", en: "Screen-off reset" },
  reconcile_break_started: { zh: "恢复对齐后进入休息", en: "Break started after resume" },
  reconcile_preview_started: { zh: "恢复对齐后进入预告", en: "Preview started after resume" },
  fullscreen_idle_fallback: { zh: "全屏久未操作，转入离开", en: "Fullscreen idle fallback" },
  break_preview_started: { zh: "进入休息前预告", en: "Break preview started" },
  break_started: { zh: "进入定时休息", en: "Scheduled break started" },
  blink_cue: { zh: "触发眨眼提示", en: "Blink cue triggered" },
  preview_to_resting: { zh: "预告结束，开始休息", en: "Preview ended, resting" },
  rest_completed: { zh: "完成本轮休息", en: "Break completed" },
  system_wake_reset: { zh: "系统休眠唤醒，重置计时", en: "System wake reset" },
  manual_pause: { zh: "手动暂停", en: "Manual pause" },
  manual_resume: { zh: "手动恢复", en: "Manual resume" },
  manual_reset: { zh: "手动重置计时", en: "Manual timer reset" },
  trial_blink: { zh: "试看眨眼", en: "Trial blink" },
  manual_blink: { zh: "手动触发眨眼", en: "Manual blink" },
  trial_preview: { zh: "试看预告", en: "Trial preview" },
  manual_preview: { zh: "手动触发预告", en: "Manual preview" },
  trial_rest: { zh: "试看休息", en: "Trial break" },
  manual_rest: { zh: "立即开始休息", en: "Manual break" },
  trial_dismissed: { zh: "结束试看", en: "Trial dismissed" },
  rest_skipped: { zh: "跳过本次休息", en: "Break skipped" },
  preview_skipped: { zh: "跳过预告", en: "Preview skipped" },
  blink_finished: { zh: "眨眼结束", en: "Blink finished" },
  dismiss_finished: { zh: "退出动画完成", en: "Dismiss finished" },
  config_resumed: { zh: "设置变更，恢复守护", en: "Resumed after config change" },
  debug_fast_forward: { zh: "调试快进倒计时", en: "Debug fast-forward" },
  state_changed: { zh: "状态变更", en: "State changed" },
};

export function getDebugMessages(lang: ResolvedLang): DebugMessages {
  return lang === "zh" ? zh : en;
}

export function formatTransitionReason(reason: string, lang: ResolvedLang): string {
  const entry = REASON_LABELS[reason];
  if (!entry) return reason;
  return lang === "zh" ? entry.zh : entry.en;
}
