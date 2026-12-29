export type BreakKind = "short" | "long";
export type SuppressReason = "none" | "idle" | "fullscreen" | "systemDnd";

export type GlobalStatus =
  | "active"
  | "paused"
  | "fullscreenDnd"
  | "systemDnd"
  | "idlePaused"
  | "preview"
  | "resting";

export interface StateTransition {
  from: GlobalStatus;
  to: GlobalStatus;
  reason: string;
}

export type Phase =
  | { type: "idle" }
  | { type: "blink"; seq: number; trial?: boolean }
  | {
      type: "preview";
      kind: BreakKind;
      remainingSec: number;
      totalSec: number;
      trial?: boolean;
      canPostpone?: boolean;
      postponeSec?: number;
    }
  | {
      type: "resting";
      kind: BreakKind;
      remainingSec: number;
      totalSec: number;
      elapsedSec: number;
      guardActive: boolean;
      trial?: boolean;
    }
  | {
      type: "dismissing";
      kind: BreakKind;
      completed: boolean;
      trial?: boolean;
    };

export interface AppConfig {
  blinkEnabled: boolean;
  blinkIntervalSec: number;
  shortBreakIntervalMin: number;
  shortBreakDurationSec: number;
  longBreakEveryNShort: number;
  longBreakDurationSec: number;
  previewDurationSec: number;
  snoozeDurationMin: number;
  strictMode: boolean;
  guardSeconds: number;
  soundEnabled: boolean;
  soundVolume: number;
  dimOpacity: number;
  vignetteIntensity: number;
  showCapsule: boolean;
  fullscreenDnd: boolean;
  idleAutoReset: boolean;
  language: "system" | "zh" | "en";
  theme: "system" | "light" | "dark";
  pauseShortcut: string;
  mobileOverlayEnabled?: boolean;
  mobileStatusCard?: boolean;
  systemDndSync?: boolean;
  onboardingCompleted?: boolean;
}

export interface TodayStats {
  date: string;
  blinkCount: number;
  shortCompleted: number;
  shortSkipped: number;
  longCompleted: number;
  longSkipped: number;
  activeFocusSec: number;
  shortPostponed?: number;
  longPostponed?: number;
}

/** Countdown of a postponed break (present during the postpone window and its final preview). */
export interface PostponeInfo {
  kind: BreakKind;
  remainingSec: number;
  totalSec: number;
}

export interface AppSnapshot {
  config: AppConfig;
  status: GlobalStatus;
  isTrial: boolean;
  phase: Phase;
  paused: boolean;
  pauseRemainingSec: number | null;
  suppressReason: SuppressReason;
  nextBlinkSec: number;
  nextBreakSec: number;
  nextBreakKind: BreakKind;
  shortCycleCount: number;
  monitorCount: number;
  chimeSeq: number;
  stats: TodayStats;
  postponed?: PostponeInfo | null;
  skipHoldMs?: number;
}

export interface PlatformCapabilities {
  platform: "windows" | "macos" | "linux" | "android" | "ios";
  isMobile: boolean;
  supportsWindowControls: boolean;
  supportsMultiWindow: boolean;
  supportsGlobalShortcuts: boolean;
  supportsAutostart: boolean;
  supportsFullscreenDnd: boolean;
  supportsSystemDnd: boolean;
  supportsSystemOverlay: boolean;
  supportsLiveCapsule: boolean;
}

export interface MobilePermissions {
  notificationsGranted: boolean;
  overlayGranted: boolean;
  batteryOptimizationIgnored: boolean;
  sdkInt: number;
  isTablet: boolean;
  supportsLiveCapsule: boolean;
  safeTopPx?: number;
  safeBottomPx?: number;
  safeLeftPx?: number;
  safeRightPx?: number;
  manufacturer?: string;
}

export const EVENT_STATE_CHANGED = "lullrest://state";
export const EVENT_STATE_TRANSITION = "lullrest://transition";
export const EVENT_NAVIGATE = "lullrest://navigate";
export const EVENT_ESC_HOLD = "lullrest://esc-hold";
export const EVENT_PERMISSIONS_CHANGED = "lullrest://permissions-changed";
export const EVENT_UPDATE_STATUS = "lullrest://update";

export type UpdatePhase =
  | "idle"
  | "checking"
  | "upToDate"
  | "available"
  | "downloading"
  | "ready"
  | "installing"
  | "error";

export interface UpdateStatus {
  phase: UpdatePhase;
  currentVersion: string;
  /** Newer version without leading `v`. */
  version: string | null;
  notes: string | null;
  downloaded: number;
  total: number | null;
  error: string | null;
  justUpdatedFrom: string | null;
  /** Desktop installs inside the app; mobile opens the APK download link. */
  inAppInstall: boolean;
}

/** A newer version is known (badge-worthy). */
export function hasPendingUpdate(status: UpdateStatus | null): boolean {
  if (!status) return false;
  return (
    status.phase === "available" ||
    status.phase === "downloading" ||
    status.phase === "ready" ||
    status.phase === "installing" ||
    (status.phase === "error" && Boolean(status.version))
  );
}

export function formatMmSs(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function defaultPauseShortcut(isMac: boolean): string {
  return isMac ? "Super+Alt+P" : "Ctrl+Alt+P";
}

export function formatShortcutParts(spec: string, isMac: boolean): string[] {
  return spec
    .split("+")
    .map((p) => p.trim())
    .filter(Boolean)
    .map((token) => {
      const upper = token.toUpperCase();
      if (upper === "SUPER" || upper === "CMD" || upper === "META") {
        return isMac ? "Cmd" : "Win";
      }
      if (upper === "ALT" || upper === "OPT" || upper === "OPTION") {
        return isMac ? "Opt" : "Alt";
      }
      if (upper === "CTRL" || upper === "CONTROL") return "Ctrl";
      if (upper === "SHIFT") return "Shift";
      return token;
    });
}

function normalizeEventKey(e: KeyboardEvent): string | null {
  const code = e.code;
  if (code.startsWith("Key") && code.length === 4) {
    return code.slice(3).toUpperCase();
  }
  if (code.startsWith("Digit") && code.length === 6) {
    return code.slice(5);
  }
  if (/^F([1-9]|1[0-2])$/.test(code)) {
    return code;
  }
  if (code === "Space") {
    return "Space";
  }
  return null;
}

export type ShortcutCaptureResult =
  | { ok: true; spec: string }
  | { ok: false; reason: "need_modifier" | "too_many_keys" | "unsupported_key" }
  | null;

export function captureShortcutFromKeyEvent(e: KeyboardEvent): ShortcutCaptureResult {
  if (["Control", "Alt", "Shift", "Meta"].includes(e.key)) {
    return null;
  }

  const primaryKey = normalizeEventKey(e);
  if (!primaryKey) {
    return { ok: false, reason: "unsupported_key" };
  }

  const mods: string[] = [];
  if (e.ctrlKey) mods.push("Ctrl");
  if (e.metaKey) mods.push("Super");
  if (e.altKey) mods.push("Alt");
  if (e.shiftKey) mods.push("Shift");

  if (mods.length === 0) {
    return { ok: false, reason: "need_modifier" };
  }
  if (mods.length + 1 > 3) {
    return { ok: false, reason: "too_many_keys" };
  }

  return { ok: true, spec: [...mods, primaryKey].join("+") };
}
