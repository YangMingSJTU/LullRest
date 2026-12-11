import { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { Eye, PersonStanding } from "lucide-react";

import { playRestEndChime } from "../shared/audio";
import { getMessages, resolveLanguage } from "../shared/i18n";
import {
  AppSnapshot,
  BreakKind,
  EVENT_STATE_CHANGED,
  formatMmSs,
} from "../shared/types";

const RING_RADIUS = 88;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export function OverlayApp() {
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null);
  const lastCompletedChimeRef = useRef<string>("");
  const lastRestInfoRef = useRef<{
    kind: BreakKind;
    remainingSec: number;
    totalSec: number;
  }>({ kind: "short", remainingSec: 20, totalSec: 20 });

  useEffect(() => {
    let active = true;
    invoke<AppSnapshot>("get_snapshot")
      .then((snap) => {
        if (active) setSnapshot(snap);
      })
      .catch(() => {});

    const unlistenPromise = listen<AppSnapshot>(EVENT_STATE_CHANGED, (event) => {
      if (active) setSnapshot(event.payload);
    });

    return () => {
      active = false;
      void unlistenPromise.then((fn) => fn());
    };
  }, []);

  // Fallback Escape key listener when overlay has focus
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        void invoke("skip_rest", { force: false });
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Play soft chime once on primary overlay when a rest completes naturally
  useEffect(() => {
    if (!snapshot) return;
    const { phase, config } = snapshot;

    if (phase.type === "resting") {
      lastRestInfoRef.current = {
        kind: phase.kind,
        remainingSec: phase.remainingSec,
        totalSec: phase.totalSec,
      };
    }

    if (phase.type === "dismissing" && phase.completed && config.soundEnabled) {
      const winLabel = getCurrentWebviewWindow().label;
      const key = `${phase.kind}-${snapshot.stats.shortCompleted}-${snapshot.stats.longCompleted}`;
      if (winLabel === "overlay-0" && lastCompletedChimeRef.current !== key) {
        lastCompletedChimeRef.current = key;
        playRestEndChime(config.soundVolume);
      }
    }
  }, [snapshot]);

  const lang = useMemo(
    () => resolveLanguage(snapshot?.config.language ?? "system"),
    [snapshot?.config.language],
  );
  const t = useMemo(() => getMessages(lang), [lang]);

  if (!snapshot) return null;

  const { phase, config } = snapshot;
  const isResting = phase.type === "resting";
  const isDismissing = phase.type === "dismissing";
  const isPreview = phase.type === "preview";
  const isBlink = phase.type === "blink";

  const activeKind: BreakKind =
    phase.type === "resting" || phase.type === "preview" || phase.type === "dismissing"
      ? phase.kind
      : lastRestInfoRef.current.kind;
  const isLong = activeKind === "long";

  const remainingSec = isResting
    ? phase.remainingSec
    : isDismissing
      ? 0
      : lastRestInfoRef.current.remainingSec;
  const totalSec = isResting
    ? Math.max(1, phase.totalSec)
    : Math.max(1, lastRestInfoRef.current.totalSec);

  const progress = Math.max(0, Math.min(1, 1 - remainingSec / totalSec));
  const strokeOffset = RING_CIRCUMFERENCE * (1 - progress);

  // Preview stage progressive darkening calculation (edge slowly darkens as countdown drops to 0)
  let previewOpacity = 0.45;
  let previewScale = 1.03;
  if (isPreview) {
    const p = 1 - phase.remainingSec / Math.max(1, phase.totalSec);
    previewOpacity = Math.min(0.95, (0.34 + p * 0.56) * (0.65 + config.vignetteIntensity * 0.45));
    previewScale = 1.04 - p * 0.07;
  }

  const vignetteClass = [
    "lull-vignette",
    isBlink ? "is-blink" : "",
    isPreview ? "is-preview" : "",
    isResting ? "is-resting" : "",
    isDismissing ? "is-dismissing" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const veilClass = [
    "lull-veil",
    isResting ? "is-resting" : "",
    isDismissing ? "is-dismissing" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const centerClass = [
    "lull-center",
    isResting ? "is-visible" : "",
    isDismissing ? "is-dismissing" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const stageStyle = {
    "--dim-opacity": String(config.dimOpacity),
    "--vignette-peak": String(config.vignetteIntensity),
    "--preview-opacity": String(previewOpacity),
    "--preview-scale": String(previewScale),
  } as React.CSSProperties;

  return (
    <div
      className={`lull-stage ${isResting ? "is-interactive" : ""}`}
      style={stageStyle}
    >
      {/* Layer 1: Edge gray-black vignette */}
      <div
        key={isBlink ? `blink-${phase.seq}` : "vignette-static"}
        className={vignetteClass}
      />

      {/* Layer 1b: Slow breathing pulse overlay during preview */}
      <div className={`lull-vignette-pulse ${isPreview ? "is-active" : ""}`} />

      {/* Layer 2: Soft charcoal fullscreen dimming veil */}
      <div className={veilClass} />

      {/* Layer 3: Centered rest guidance */}
      <div className={centerClass}>
        <div className={`lull-badge ${isLong ? "is-long" : ""}`}>
          {isLong ? <PersonStanding size={15} strokeWidth={1.8} /> : <Eye size={15} strokeWidth={1.8} />}
          <span>{isLong ? t.longRestBadge : t.shortRestBadge}</span>
        </div>

        <div className="lull-ring-wrap">
          <div className="lull-ring-halo" />
          <svg className="lull-ring-svg" viewBox="0 0 196 196">
            <circle className="lull-ring-track" cx="98" cy="98" r={RING_RADIUS} />
            <circle
              className={`lull-ring-progress ${isLong ? "is-long" : ""}`}
              cx="98"
              cy="98"
              r={RING_RADIUS}
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={strokeOffset}
            />
          </svg>
          <div className="lull-timer-text">{formatMmSs(remainingSec)}</div>
        </div>

        <h1 className={`lull-title ${isLong ? "is-long" : ""}`}>
          {isLong ? t.longRestTitle : t.shortRestTitle}
        </h1>
        <p className="lull-subtitle">
          {isLong ? t.longRestSubtitle : t.shortRestSubtitle}
        </p>

        <div className="lull-actions">
          {config.strictMode ? (
            <span className="lull-strict-note">{t.strictModeHint}</span>
          ) : (
            <>
              <button
                type="button"
                className="lull-btn lull-btn-ghost"
                onClick={() => void invoke("extend_rest", { extraSec: 60 })}
              >
                {t.extendOneMin}
              </button>
              <button
                type="button"
                className="lull-btn"
                disabled={isResting && phase.guardActive}
                onClick={() => void invoke("skip_rest", { force: false })}
              >
                {isResting && phase.guardActive ? t.skipGuardHint : t.skipBtn}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
