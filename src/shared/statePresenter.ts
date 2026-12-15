import { Messages } from "./i18n";
import { AppSnapshot, formatMmSs } from "./types";

export type StatusTone = "active" | "paused" | "resting";

export interface PresentedState {
  statusTone: StatusTone;
  statusLabel: string;
  statusDotColor: string;
  isFrozen: boolean;
  isLongNext: boolean;
  dialColor: string;
  auraColor: string;
  remainingFrac: number;
  elapsedFrac: number;
  blinkRemainingFrac: number;
  trayTitle: string;
  trayTime: string;
  trayProgressFrac: number;
  trayRingColor: string;
}

/**
 * Single authoritative UI projection layer shared across Main Window and Tray Menu.
 * Derives all visual tones, labels, and progress fractions strictly from `snapshot.status`
 * so status colors and labels can never drift or contradict across surfaces.
 */
export function presentAppState(snapshot: AppSnapshot, t: Messages): PresentedState {
  const { config, status, phase, nextBreakKind } = snapshot;
  const breakTotalSec = Math.max(1, config.shortBreakIntervalMin * 60);
  const blinkTotalSec = Math.max(1, config.blinkIntervalSec);

  const remainingFrac = Math.max(0, Math.min(1, snapshot.nextBreakSec / breakTotalSec));
  const elapsedFrac = Math.max(0.04, Math.min(1, 1 - remainingFrac));
  const blinkRemainingFrac = Math.max(0, Math.min(1, snapshot.nextBlinkSec / blinkTotalSec));
  const isLongNext = nextBreakKind === "long";

  const isFrozen =
    status === "paused" ||
    status === "fullscreenDnd" ||
    status === "systemDnd" ||
    status === "idlePaused";

  const statusTone: StatusTone = isFrozen
    ? "paused"
    : status === "preview" || status === "resting"
      ? "resting"
      : "active";

  const statusLabel =
    status === "paused"
      ? t.statusPaused
      : status === "fullscreenDnd"
        ? t.statusFullscreenDnd
        : status === "systemDnd"
          ? t.statusSystemDnd
          : status === "idlePaused"
            ? t.statusIdlePaused
            : t.statusActive;

  // Authoritative status dot color: Active is ALWAYS emerald green; frozen/suppressed is amber
  const statusDotColor =
    statusTone === "paused"
      ? "var(--accent-paused)"
      : statusTone === "resting"
        ? "var(--ring-active)"
        : "var(--accent-active)";

  const dialColor = isFrozen
    ? "var(--accent-paused)"
    : isLongNext
      ? "var(--accent-long)"
      : "var(--ring-active)";

  const auraColor = isFrozen
    ? "var(--aura-paused)"
    : isLongNext
      ? "var(--aura-long)"
      : "var(--aura-active)";

  let trayTitle = isLongNext ? t.nextLongBreak : t.nextShortBreak;
  let trayTime = formatMmSs(snapshot.nextBreakSec);
  let trayProgressFrac = remainingFrac;

  if (status === "paused") {
    trayTitle = t.statusPaused;
  } else if (status === "fullscreenDnd") {
    trayTitle = t.statusFullscreenDnd;
  } else if (status === "systemDnd") {
    trayTitle = t.statusSystemDnd;
  } else if (status === "idlePaused") {
    trayTitle = t.statusIdlePaused;
    trayProgressFrac = 1;
  } else if (status === "preview" && phase.type === "preview") {
    trayTitle = phase.kind === "long" ? t.trayPreviewLong : t.trayPreviewShort;
    trayTime = `${phase.remainingSec}s`;
    trayProgressFrac = Math.max(
      0,
      Math.min(1, phase.remainingSec / Math.max(1, phase.totalSec)),
    );
  } else if (status === "resting" && phase.type === "resting") {
    trayTitle = phase.kind === "long" ? t.trayRestingLong : t.trayRestingShort;
    trayTime = formatMmSs(phase.remainingSec);
    trayProgressFrac = Math.max(
      0,
      Math.min(1, phase.remainingSec / Math.max(1, phase.totalSec)),
    );
  }

  return {
    statusTone,
    statusLabel,
    statusDotColor,
    isFrozen,
    isLongNext,
    dialColor,
    auraColor,
    remainingFrac,
    elapsedFrac,
    blinkRemainingFrac,
    trayTitle,
    trayTime,
    trayProgressFrac,
    trayRingColor: dialColor,
  };
}
