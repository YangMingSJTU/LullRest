import { invoke } from "@tauri-apps/api/core";
import { Pause, Play, RotateCcw } from "lucide-react";

import { Messages } from "../shared/i18n";
import { PresentedState } from "../shared/statePresenter";
import { TickDial } from "../shared/TickDial";
import { AppSnapshot, formatMmSs } from "../shared/types";
import { StatCell } from "./components";

function formatFocusDuration(sec: number): string {
  const totalMin = Math.floor(sec / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export function FocusView({
  snapshot,
  presented,
  t,
}: {
  snapshot: AppSnapshot;
  presented: PresentedState;
  t: Messages;
}) {
  const { config, stats } = snapshot;
  const totalCycles = Math.max(1, config.longBreakEveryNShort);
  const currentCycleIndex = Math.min(totalCycles - 1, snapshot.shortCycleCount);

  const rhythmSegments = Array.from({ length: totalCycles }).map((_, idx) => ({
    label: `${(idx + 1) * config.shortBreakIntervalMin}m`,
    isLong: idx === totalCycles - 1,
    pct:
      idx < currentCycleIndex
        ? 100
        : idx === currentCycleIndex
          ? Math.round(presented.elapsedFrac * 100)
          : 0,
    active: idx === currentCycleIndex,
  }));

  return (
    <main className="relative z-10 flex flex-1 flex-col justify-between px-7 pt-1 pb-6">
      {/* Upper Hero: Dual Concentric Dial + Compact Right Deck */}
      <div className="grid flex-1 grid-cols-[276px_1fr] items-center gap-7">
        {/* Left: Outer 60-Tick Break Ring + Inner 1.5px Blink Arc */}
        <div className="flex items-center justify-center">
          <div className="relative flex h-[240px] w-[240px] items-center justify-center">
            <div
              className="lull-halo-outer"
              style={{ animationPlayState: presented.isFrozen ? "paused" : "running" }}
            />
            <TickDial
              size={236}
              progress={presented.remainingFrac}
              activeColor={presented.dialColor}
              trackColor="var(--ring-track)"
              showInner={config.blinkEnabled}
              innerProgress={presented.blinkRemainingFrac}
              innerColor={
                presented.isFrozen ? "var(--ring-track)" : "var(--blink-ring-active)"
              }
              innerTrackColor="var(--blink-ring-track)"
            />
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="font-mono text-[38px] font-light leading-none tracking-[-0.025em] tabular-nums">
                {formatMmSs(snapshot.nextBreakSec)}
              </span>
              <span className="mt-2 text-[11.5px] font-medium tracking-[0.02em] text-[var(--text-secondary)]">
                {snapshot.status === "paused"
                  ? t.statusPaused
                  : presented.isLongNext
                    ? t.nextLongBreak
                    : t.nextShortBreak}
              </span>
              {config.blinkEnabled && (
                <span className="mt-1.5 inline-flex items-center gap-1.5 font-mono text-[10.5px] tabular-nums text-[var(--text-tertiary)]">
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{
                      background: presented.isFrozen
                        ? "var(--text-tertiary)"
                        : "var(--blink-ring-active)",
                      opacity: presented.isFrozen ? 0.45 : 0.95,
                    }}
                  />
                  <span>
                    {presented.isFrozen
                      ? `${t.nextBlink} —`
                      : `${t.nextBlink} ${formatMmSs(snapshot.nextBlinkSec)}`}
                  </span>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right: 3-Stage Rhythm Track + Refined Compact Action Bar */}
        <div className="flex flex-col gap-4">
          <div className="lull-card rounded-[14px] px-4 py-3.5">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-[11.5px] font-medium text-[var(--text-secondary)]">
                {t.rhythmTitle}
              </span>
              <div className="flex items-center gap-1.5 font-mono text-[10.5px] text-[var(--text-tertiary)]">
                {snapshot.monitorCount > 1 && (
                  <>
                    <span>{t.monitorsShort(snapshot.monitorCount)}</span>
                    <span>·</span>
                  </>
                )}
                <span>
                  {currentCycleIndex + 1} / {totalCycles}
                </span>
              </div>
            </div>

            <div
              className="grid gap-2.5"
              style={{ gridTemplateColumns: `repeat(${totalCycles}, minmax(0, 1fr))` }}
            >
              {rhythmSegments.map((seg) => (
                <div key={seg.label} className="flex flex-col gap-1.5">
                  <div className="h-[5px] overflow-hidden rounded-full bg-[var(--ring-track)]">
                    <div
                      className="h-full rounded-full transition-all duration-700"
                      style={{
                        width: `${seg.pct}%`,
                        background: seg.isLong ? "var(--accent-long)" : "var(--ring-active)",
                        opacity: seg.active ? 1 : 0.72,
                      }}
                    />
                  </div>
                  <span
                    className={`text-center font-mono text-[10px] ${
                      seg.active
                        ? "font-semibold text-[var(--text-primary)]"
                        : "text-[var(--text-tertiary)]"
                    }`}
                  >
                    {seg.label}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Action Row: Pause + Rest Now on left, Reset anchored on right */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void invoke("toggle_pause")}
                className="lull-btn-primary inline-flex h-8 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 text-[12px] font-medium"
              >
                {snapshot.paused ? (
                  <Play size={11.5} fill="currentColor" />
                ) : (
                  <Pause size={11.5} fill="currentColor" />
                )}
                <span>{snapshot.paused ? t.btnResume : t.btnPause}</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  void invoke("trigger_rest_now", {
                    kind: snapshot.nextBreakKind,
                    trial: false,
                  })
                }
                className="lull-btn-secondary inline-flex h-8 shrink-0 items-center justify-center whitespace-nowrap rounded-full px-3.5 text-[12px] font-medium"
              >
                {t.btnRestNow}
              </button>
            </div>

            <button
              type="button"
              onClick={() => void invoke("reset_timer")}
              title={t.btnResetTitle}
              className="lull-btn-secondary flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            >
              <RotateCcw size={12.5} strokeWidth={1.9} />
            </button>
          </div>
        </div>
      </div>

      {/* Bottom: Full-Width Airy Today Stats Strip */}
      <section className="lull-card grid grid-cols-4 divide-x divide-[var(--divider)] rounded-[14px] py-3">
        <StatCell label={t.statFocusTime} value={formatFocusDuration(stats.activeFocusSec)} />
        <StatCell label={t.statShortDone} value={String(stats.shortCompleted)} />
        <StatCell label={t.statLongDone} value={String(stats.longCompleted)} />
        <StatCell label={t.statBlinks} value={String(stats.blinkCount)} />
      </section>
    </main>
  );
}
