import { invoke } from "@tauri-apps/api/core";
import { Clock, Eye, Pause, PersonStanding, Play, RotateCcw, Sparkles } from "lucide-react";

import { Messages } from "../shared/i18n";
import { PresentedState } from "../shared/statePresenter";
import { EclipseDial } from "../shared/TickDial";
import { AppSnapshot, formatMmSs } from "../shared/types";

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

  const focusTotalMin = Math.floor(stats.activeFocusSec / 60);
  const focusHours = Math.floor(focusTotalMin / 60);
  const focusMins = focusTotalMin % 60;

  const restedSec =
    stats.shortCompleted * config.shortBreakDurationSec +
    stats.longCompleted * config.longBreakDurationSec;
  const restBadge =
    restedSec <= 0
      ? t.statTodayBadge
      : restedSec < 60
        ? t.statRestedSec(restedSec)
        : t.statRestedMin(Math.round(restedSec / 60));

  const secondaryStats = [
    {
      key: "short",
      label: t.statShortDone,
      value: stats.shortCompleted,
      icon: <Eye size={12.5} strokeWidth={1.9} style={{ color: "var(--accent-active)" }} />,
    },
    {
      key: "long",
      label: t.statLongDone,
      value: stats.longCompleted,
      icon: <PersonStanding size={13} strokeWidth={1.9} style={{ color: "var(--accent-long)" }} />,
    },
    {
      key: "blink",
      label: t.statBlinks,
      value: stats.blinkCount,
      icon: <Sparkles size={12.5} strokeWidth={1.9} style={{ color: "var(--blink-ring-active)" }} />,
    },
  ];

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
    <main className="relative z-10 flex flex-1 flex-col overflow-y-auto px-4 pt-1 pb-3 md:overflow-hidden md:px-7 md:pt-1 md:pb-6">
      <div className="mx-auto flex w-full max-w-[780px] flex-1 flex-col justify-between gap-3.5 md:gap-4">
        {/* Upper Hero: Dual Concentric Dial + Compact Right Deck */}
        <div className="grid flex-1 grid-cols-1 items-center gap-3.5 md:grid-cols-[276px_1fr] md:gap-7">
          {/* Pure Solar Eclipse Halo Dial + Curved Lower Blink Arc */}
          <div className="flex items-center justify-center py-0.5 md:py-0">
            <div className="relative flex h-[236px] w-[236px] items-center justify-center md:h-[240px] md:w-[240px]">
              <div
                className="lull-eclipse-aura"
                style={{
                  background: `radial-gradient(circle, ${presented.auraColor} 0%, transparent 72%)`,
                  animationPlayState: presented.isFrozen ? "paused" : "running",
                }}
              />
              <EclipseDial
                size={232}
                progress={presented.remainingFrac}
                activeColor={presented.dialColor}
                trackColor="var(--ring-track)"
                showBlink={config.blinkEnabled}
                blinkProgress={presented.blinkRemainingFrac}
                blinkColor={
                  presented.isFrozen ? "var(--text-tertiary)" : "var(--dial-blink-active)"
                }
                blinkTrackColor="var(--dial-blink-track)"
                frozen={presented.isFrozen}
              />
              <div
                className={`pointer-events-none absolute inset-0 flex flex-col items-center justify-center ${
                  config.blinkEnabled ? "pb-2" : ""
                }`}
              >
                <span className="font-mono text-[42px] font-light leading-none tracking-[-0.03em] tabular-nums md:text-[39px]">
                  {formatMmSs(snapshot.nextBreakSec)}
                </span>
                <span className="mt-2 text-[13.5px] font-medium tracking-[0.02em] text-[var(--text-secondary)] md:text-[12.5px]">
                  {snapshot.status === "paused"
                    ? t.statusPaused
                    : presented.isLongNext
                      ? t.nextLongBreak
                      : t.nextShortBreak}
                </span>
                {config.blinkEnabled && (
                  <span
                    className="mt-3 font-mono text-[12px] tabular-nums md:mt-2.5 md:text-[11.5px]"
                    style={{
                      color: presented.isFrozen
                        ? "var(--text-tertiary)"
                        : "var(--dial-blink-active)",
                    }}
                  >
                    {presented.isFrozen
                      ? `${t.nextBlink} —`
                      : `${t.nextBlink} ${formatMmSs(snapshot.nextBlinkSec)}`}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Right: 3-Stage Rhythm Track + Refined Compact Action Bar */}
          <div className="flex flex-col gap-3.5 md:gap-4">
            {/* Action Row on narrow screens sits right under dial; on wide screens sits under rhythm */}
            <div className="order-2 lull-card rounded-[15px] px-4 py-4 md:order-1 md:rounded-[14px] md:py-3.5">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-[13.5px] font-medium text-[var(--text-secondary)] md:text-[12.5px]">
                  {t.rhythmTitle}
                </span>
                <div className="flex items-center gap-1.5 font-mono text-[12px] text-[var(--text-tertiary)] md:text-[11px]">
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
                    <div className="h-[6px] overflow-hidden rounded-full bg-[var(--ring-track)] md:h-[5px]">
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
                      className={`text-center font-mono text-[12px] md:text-[11px] ${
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
            <div className="order-1 flex items-center justify-between gap-2.5 md:order-2 md:gap-2">
              <div className="flex items-center gap-2.5 md:gap-2">
                <button
                  type="button"
                  onClick={() => void invoke("toggle_pause")}
                  className="lull-btn-primary inline-flex h-[46px] shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full px-6 text-[14.5px] font-medium md:h-9 md:gap-1.5 md:px-4.5 md:text-[13px]"
                >
                  {snapshot.paused ? (
                    <Play size={14} fill="currentColor" className="md:h-3 md:w-3" />
                  ) : (
                    <Pause size={14} fill="currentColor" className="md:h-3 md:w-3" />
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
                  className="lull-btn-secondary inline-flex h-[46px] shrink-0 items-center justify-center whitespace-nowrap rounded-full px-5 text-[14.5px] font-medium md:h-9 md:px-4 md:text-[13px]"
                >
                  {t.btnRestNow}
                </button>
              </div>

              <button
                type="button"
                onClick={() => void invoke("reset_timer")}
                title={t.btnResetTitle}
                className="lull-btn-secondary flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] md:h-9 md:w-9"
              >
                <RotateCcw size={16} strokeWidth={1.9} className="md:h-3.5 md:w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Bottom: 2x2 on narrow screens, 1 Primary + 3 Secondary Bento Stats on >=680px */}
        <section className="grid grid-cols-2 gap-2.5 md:grid-cols-[1.38fr_1fr_1fr_1fr]">
          <div className="lull-card flex flex-col justify-between gap-2 rounded-[14px] px-3.5 py-2.5 md:rounded-[13px]">
            <div className="flex items-center justify-between gap-1.5">
              <span className="inline-flex min-w-0 items-center gap-1.5 whitespace-nowrap text-[12.5px] font-medium text-[var(--text-secondary)] md:text-[12px]">
                <Clock size={13.5} strokeWidth={1.9} className="shrink-0 md:h-3 md:w-3" />
                <span className="truncate">{t.statFocusTime}</span>
              </span>
              <span className="shrink-0 rounded-full bg-[var(--btn-ghost-bg)] px-2 py-[2px] font-mono text-[10.5px] text-[var(--text-tertiary)] md:py-[1px]">
                {restBadge}
              </span>
            </div>
            <div className="font-mono text-[22px] font-semibold leading-none tracking-tight tabular-nums text-[var(--text-primary)] md:text-[20px]">
              {focusHours > 0 ? (
                <>
                  <span>{focusHours}</span>
                  <span className="ml-0.5 mr-1.5 text-[12px] font-normal text-[var(--text-tertiary)] md:text-[11.5px]">
                    h
                  </span>
                  <span>{focusMins}</span>
                  <span className="ml-0.5 text-[12px] font-normal text-[var(--text-tertiary)] md:text-[11.5px]">
                    m
                  </span>
                </>
              ) : (
                <>
                  <span>{focusMins}</span>
                  <span className="ml-0.5 text-[12px] font-normal text-[var(--text-tertiary)] md:text-[11.5px]">
                    m
                  </span>
                </>
              )}
            </div>
          </div>

          {secondaryStats.map((item) => (
            <div
              key={item.key}
              className="lull-card flex flex-col justify-between gap-2 rounded-[14px] px-3.5 py-2.5 md:rounded-[13px]"
            >
              <span className="inline-flex min-w-0 items-center gap-1.5 whitespace-nowrap text-[12.5px] font-medium text-[var(--text-secondary)] md:text-[12px]">
                {item.icon}
                <span className="truncate">{item.label}</span>
              </span>
              <div className="font-mono text-[22px] font-semibold leading-none tracking-tight tabular-nums text-[var(--text-primary)] md:text-[20px]">
                <span>{item.value}</span>
                {t.statUnitCount && (
                  <span className="ml-1 text-[12px] font-normal text-[var(--text-tertiary)] md:text-[11.5px]">
                    {t.statUnitCount}
                  </span>
                )}
              </div>
            </div>
          ))}
        </section>
      </div>
    </main>
  );
}
