import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Eye, PersonStanding } from "lucide-react";

import { playRestEndChime } from "./audio";
import { useHoldAction } from "./hooks";
import { getMessages, resolveLanguage } from "./i18n";
import { TickDial } from "./TickDial";
import { AppSnapshot, BreakKind, EVENT_ESC_HOLD, formatMmSs } from "./types";

const DEFAULT_HOLD_TO_SKIP_MS = 1500;

export function OverlayStage({
  snapshot,
  shouldPlayChime,
  embedded = false,
}: {
  snapshot: AppSnapshot | null;
  shouldPlayChime: boolean;
  embedded?: boolean;
}) {
  const [controlsIdle, setControlsIdle] = useState(false);
  const [escHeldLocal, setEscHeldLocal] = useState(false);
  const [escHeldGlobal, setEscHeldGlobal] = useState(false);
  const [compactViewport, setCompactViewport] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth < 680 : false,
  );

  const idleTimerRef = useRef<number | null>(null);
  const lastChimeSeqRef = useRef<number | null>(null);
  const lastRestInfoRef = useRef<{
    kind: BreakKind;
    remainingSec: number;
    totalSec: number;
    elapsedSec: number;
    trial: boolean;
  }>({ kind: "short", remainingSec: 20, totalSec: 20, elapsedSec: 0, trial: false });

  useEffect(() => {
    const onResize = () => setCompactViewport(window.innerWidth < 680);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const phaseType = snapshot?.phase.type;
  const isResting = phaseType === "resting";
  const isTrialRest =
    snapshot?.phase.type === "resting"
      ? Boolean(snapshot.phase.trial)
      : lastRestInfoRef.current.trial;

  const triggerSkip = useCallback(() => {
    void invoke("skip_rest", { force: false });
  }, []);

  // Escalates with consecutive skips (1.5s -> 3s -> 5s); computed by the Rust FSM.
  const holdToSkipMs = snapshot?.skipHoldMs ?? DEFAULT_HOLD_TO_SKIP_MS;
  const todaySkipped = (snapshot?.stats.shortSkipped ?? 0) + (snapshot?.stats.longSkipped ?? 0);

  const hold = useHoldAction({
    durationMs: isTrialRest ? 0 : holdToSkipMs,
    enabled: isResting,
    externalHeld: escHeldLocal || escHeldGlobal,
    onComplete: triggerSkip,
  });

  // Reset hold states when leaving resting phase
  useEffect(() => {
    if (!isResting) {
      setEscHeldLocal(false);
      setEscHeldGlobal(false);
      hold.cancelHold();
    }
  }, [isResting, hold.cancelHold]);

  // Listen to global Escape hold events (desktop) + local window Escape key (fallback & embedded)
  useEffect(() => {
    const unlistenPromise = listen<boolean>(EVENT_ESC_HOLD, (event) => {
      setEscHeldGlobal(Boolean(event.payload));
    });

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.repeat && isResting) {
        setEscHeldLocal(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setEscHeldLocal(false);
      }
    };
    const onBlur = () => {
      setEscHeldLocal(false);
      setEscHeldGlobal(false);
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);

    return () => {
      void unlistenPromise.then((fn) => fn());
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [isResting]);

  // Auto-fade controls after 2.2s of pointer/touch stillness during rest
  useEffect(() => {
    if (!isResting || hold.isHolding) {
      setControlsIdle(false);
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
      return;
    }

    const scheduleFade = () => {
      setControlsIdle(false);
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
      }
      idleTimerRef.current = window.setTimeout(() => {
        setControlsIdle(true);
      }, 2200);
    };

    scheduleFade();
    window.addEventListener("mousemove", scheduleFade);
    window.addEventListener("pointerdown", scheduleFade);
    window.addEventListener("touchstart", scheduleFade, { passive: true });
    return () => {
      window.removeEventListener("mousemove", scheduleFade);
      window.removeEventListener("pointerdown", scheduleFade);
      window.removeEventListener("touchstart", scheduleFade);
      if (idleTimerRef.current !== null) {
        window.clearTimeout(idleTimerRef.current);
        idleTimerRef.current = null;
      }
    };
  }, [isResting, hold.isHolding]);

  // Play soft chime once when FSM advances `chimeSeq`
  useEffect(() => {
    if (!snapshot) return;
    const { phase, config, chimeSeq } = snapshot;

    if (phase.type === "resting") {
      lastRestInfoRef.current = {
        kind: phase.kind,
        remainingSec: phase.remainingSec,
        totalSec: phase.totalSec,
        elapsedSec: phase.elapsedSec,
        trial: Boolean(phase.trial),
      };
    }

    if (lastChimeSeqRef.current === null) {
      lastChimeSeqRef.current = chimeSeq;
      return;
    }

    if (chimeSeq > lastChimeSeqRef.current) {
      lastChimeSeqRef.current = chimeSeq;
      if (config.soundEnabled && shouldPlayChime) {
        playRestEndChime(config.soundVolume);
      }
    }
  }, [snapshot, shouldPlayChime]);

  const lang = useMemo(
    () => resolveLanguage(snapshot?.config.language ?? "system"),
    [snapshot?.config.language],
  );
  const t = useMemo(() => getMessages(lang), [lang]);

  if (!snapshot) return null;
  if (embedded && snapshot.phase.type === "idle") return null;

  const { phase, config } = snapshot;
  const isDismissing = phase.type === "dismissing";
  const isPreview = phase.type === "preview";
  const isBlink = phase.type === "blink";

  const activeKind: BreakKind =
    phase.type === "resting" || phase.type === "preview" || phase.type === "dismissing"
      ? phase.kind
      : lastRestInfoRef.current.kind;
  const isLong = activeKind === "long";

  const remainingSec = isResting && phase.type === "resting"
    ? phase.remainingSec
    : isDismissing
      ? 0
      : lastRestInfoRef.current.remainingSec;
  const totalSec = isResting && phase.type === "resting"
    ? Math.max(1, phase.totalSec)
    : Math.max(1, lastRestInfoRef.current.totalSec);
  const elapsedSec = isResting && phase.type === "resting"
    ? phase.elapsedSec
    : lastRestInfoRef.current.elapsedSec;

  const remainingFrac = Math.max(0, Math.min(1, remainingSec / totalSec));
  const isInhale = Math.floor(elapsedSec / 4) % 2 === 0;
  const breathCue = isLong
    ? isInhale
      ? t.breathInhaleLong
      : t.breathExhaleLong
    : isInhale
      ? t.breathInhaleShort
      : t.breathExhaleShort;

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

  const isPureBlack = config.dimOpacity >= 0.995;

  const veilClass = [
    "lull-veil",
    isLong ? "is-long" : "",
    isPureBlack ? "is-pure-black" : "",
    isResting ? "is-resting" : "",
    isDismissing ? "is-dismissing" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const centerClass = [
    "lull-center",
    isResting ? "is-visible" : "",
    isDismissing ? "is-dismissing" : "",
    controlsIdle ? "is-idle-controls" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const stageStyle = {
    "--dim-opacity": String(config.dimOpacity),
    "--vignette-peak": String(config.vignetteIntensity),
    "--preview-opacity": String(previewOpacity),
    "--preview-scale": String(previewScale),
  } as React.CSSProperties;

  const skipLabel = isTrialRest
    ? t.skipBtn
    : hold.isHolding
      ? t.skipHolding(todaySkipped)
      : t.skipHoldHint(holdToSkipMs);

  return (
    <div className={`lull-stage ${isResting ? "is-interactive" : ""}`} style={stageStyle}>
      {/* Layer 1: Edge gray-black vignette */}
      <div key={isBlink ? `blink-${phase.seq}` : "vignette-static"} className={vignetteClass} />

      {/* Layer 1b: Slow breathing pulse overlay during preview */}
      <div className={`lull-vignette-pulse ${isPreview ? "is-active" : ""}`} />

      {/* Layer 2: Soft charcoal / warm dusk / pure black fullscreen dimming veil */}
      <div className={veilClass} />

      {/* Layer 2b: Ultra-low-glare breathing ambient orb (hidden on 100% pure black) */}
      {!isPureBlack && (
        <div
          className={`lull-ambient-orb ${isLong ? "is-long" : ""} ${isResting ? "is-visible" : ""}`}
        />
      )}

      {/* Layer 3: Centered meditative rest guidance */}
      <div className={centerClass}>
        <div className={`lull-badge ${isLong ? "is-long" : ""}`}>
          {isLong ? (
            <PersonStanding size={14} strokeWidth={1.8} />
          ) : (
            <Eye size={14} strokeWidth={1.8} />
          )}
          <span>{isLong ? t.longRestBadge : t.shortRestBadge}</span>
        </div>

        <div className="lull-ring-wrap">
          <div className="lull-ripple" />
          <div className="lull-ripple-2" />
          <TickDial
            size={compactViewport ? 236 : 248}
            progress={remainingFrac}
            activeColor={isLong ? "rgba(244, 224, 194, 0.9)" : "rgba(240, 244, 250, 0.9)"}
            trackColor="rgba(255, 255, 255, 0.11)"
            tickLength={compactViewport ? 10 : 11}
            dotRadius={compactViewport ? 3.1 : 3.1}
          />
          <div className="lull-timer-stack">
            <div className="lull-timer-text">{formatMmSs(remainingSec)}</div>
            <div className="lull-breath-cue">{breathCue}</div>
          </div>
        </div>

        <h1 className={`lull-title ${isLong ? "is-long" : ""}`}>
          {isLong ? t.longRestTitle : t.shortRestTitle}
        </h1>
        <p className="lull-subtitle">
          {isLong ? t.longRestSubtitle : t.shortRestSubtitle}
        </p>

        <div className="lull-actions">
          <button
            type="button"
            className="lull-btn lull-btn-ghost"
            onClick={() => void invoke("extend_rest", { extraSec: 60 })}
          >
            {t.extendOneMin}
          </button>
          <button
            type="button"
            className={`lull-btn ${isTrialRest ? "" : "lull-btn-hold"}`}
            onClick={isTrialRest ? triggerSkip : undefined}
            {...(isTrialRest ? {} : hold.bindPointer)}
          >
            {!isTrialRest && (
              <span
                className="lull-btn-hold-fill"
                style={{ transform: `scaleX(${hold.progress})` }}
              />
            )}
            <span className="lull-btn-label">{skipLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
