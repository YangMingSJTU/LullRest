import { useMemo } from "react";
import { invoke } from "@tauri-apps/api/core";

import { getMessages, resolveLanguage } from "./i18n";
import { SmoothRing } from "./TickDial";
import { AppSnapshot } from "./types";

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

  if (!snapshot || snapshot.phase.type !== "preview") {
    return null;
  }
  if (embedded && !snapshot.config.showCapsule) {
    return null;
  }

  const { kind, remainingSec, totalSec, trial } = snapshot.phase;
  const isLong = kind === "long";
  const frac = Math.max(0, Math.min(1, remainingSec / Math.max(1, totalSec)));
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
        <button
          type="button"
          className="capsule-btn-primary"
          onClick={() =>
            void invoke("trigger_rest_now", {
              kind,
              trial: Boolean(trial ?? snapshot.isTrial),
            })
          }
        >
          {t.capsuleRestNow}
        </button>
      </div>
    </div>
  );
}
