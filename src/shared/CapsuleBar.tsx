import { useMemo } from "react";
import { invoke } from "@tauri-apps/api/core";

import { getMessages, resolveLanguage } from "./i18n";
import { SmoothRing } from "./TickDial";
import { AppSnapshot, BreakKind } from "./types";

/**
 * Pre-break capsule. Visible during the 15s preview, and throughout a postponed break's countdown
 * (same look, so the hand-off into the final preview is seamless) so the user can rest early.
 */
export function CapsuleBar({
  snapshot,
  embedded = false,
}: {
  snapshot: AppSnapshot | null;
  embedded?: boolean;
}) {
  const lang = useMemo(
    () => resolveLanguage(snapshot?.config.language ?? "system"),
    [snapshot?.config.language],
  );
  const t = useMemo(() => getMessages(lang), [lang]);

  if (!snapshot) {
    return null;
  }
  if (embedded && !snapshot.config.showCapsule) {
    return null;
  }

  const { phase } = snapshot;
  const postponed = snapshot.postponed ?? null;

  let kind: BreakKind;
  let remainingSec: number;
  let ringRemaining: number;
  let ringTotal: number;
  let trial = false;
  let canPostpone = false;

  if (phase.type === "preview") {
    kind = phase.kind;
    remainingSec = phase.remainingSec;
    trial = Boolean(phase.trial ?? snapshot.isTrial);
    canPostpone = Boolean(phase.canPostpone);
    // After a postpone, keep the ring on the postpone scale so it keeps draining smoothly.
    ringRemaining = postponed ? postponed.remainingSec : phase.remainingSec;
    ringTotal = postponed ? postponed.totalSec : phase.totalSec;
  } else if (postponed) {
    kind = postponed.kind;
    remainingSec = postponed.remainingSec;
    ringRemaining = postponed.remainingSec;
    ringTotal = postponed.totalSec;
  } else {
    return null;
  }

  const isLong = kind === "long";
  const frac = Math.max(0, Math.min(1, ringRemaining / Math.max(1, ringTotal)));
  const ringColor = isLong ? "#e6c69c" : "#eef2f8";

  return (
    <div className={`capsule-shell ${embedded ? "is-embedded" : ""}`}>
      <div className="capsule-pill">
        <div className="capsule-ring">
          <SmoothRing
            size={20}
            radius={8}
            strokeWidth={2}
            progress={frac}
            activeColor={ringColor}
            trackColor="rgba(255, 255, 255, 0.16)"
          />
        </div>
        <span className="capsule-text">
          {isLong ? t.capsuleLongLabel(remainingSec) : t.capsuleShortLabel(remainingSec)}
        </span>
        {canPostpone && (
          <button
            type="button"
            className="capsule-btn-ghost"
            onClick={() => void invoke("postpone_break")}
          >
            {t.capsulePostpone}
          </button>
        )}
        <button
          type="button"
          className="capsule-btn-primary"
          onClick={() => void invoke("trigger_rest_now", { kind, trial })}
        >
          {t.capsuleRestNow}
        </button>
      </div>
    </div>
  );
}
