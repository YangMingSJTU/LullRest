export type BreakKind = "short" | "long";
export type SuppressReason = "none" | "idle" | "fullscreen";

export type Phase =
  | { type: "idle" }
  | { type: "blink"; seq: number }
  | {
      type: "preview";
      kind: BreakKind;
      remainingSec: number;
      totalSec: number;
    }
  | {
      type: "resting";
      kind: BreakKind;
      remainingSec: number;
      totalSec: number;
      elapsedSec: number;
      guardActive: boolean;
    }
  | {
      type: "dismissing";
      kind: BreakKind;
      completed: boolean;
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
}

export interface TodayStats {
  date: string;
  blinkCount: number;
  shortCompleted: number;
  shortSkipped: number;
  longCompleted: number;
  longSkipped: number;
  activeFocusSec: number;
}

export interface AppSnapshot {
  config: AppConfig;
  phase: Phase;
  paused: boolean;
  pauseRemainingSec: number | null;
  suppressReason: SuppressReason;
  nextBlinkSec: number;
  nextBreakSec: number;
  nextBreakKind: BreakKind;
  shortCycleCount: number;
  monitorCount: number;
  stats: TodayStats;
}

export const EVENT_STATE_CHANGED = "lullrest://state";
export const EVENT_NAVIGATE = "lullrest://navigate";

export function formatMmSs(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
