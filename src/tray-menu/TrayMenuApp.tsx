import { useEffect, useMemo } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Pause, Play, Power, RotateCcw, Settings, Sparkles, Timer } from "lucide-react";

import { useAppSnapshot, useSyncTheme, useUpdateStatus } from "../shared/hooks";
import { getMessages, resolveLanguage } from "../shared/i18n";
import { presentAppState } from "../shared/statePresenter";
import { SmoothRing } from "../shared/TickDial";
import { hasPendingUpdate } from "../shared/types";

export function TrayMenuApp() {
  const [snapshot] = useAppSnapshot();
  const [updateStatus] = useUpdateStatus();
  useSyncTheme(snapshot?.config.theme ?? "system");

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        void invoke("hide_tray_menu");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const lang = useMemo(
    () => resolveLanguage(snapshot?.config.language ?? "system"),
    [snapshot?.config.language],
  );
  const t = useMemo(() => getMessages(lang), [lang]);
  const isMac = useMemo(() => navigator.userAgent.toLowerCase().includes("mac"), []);

  if (!snapshot) {
    return <div className={`h-full w-full bg-[var(--tray-bg)] ${isMac ? "rounded-[12px]" : ""}`} />;
  }

  const presented = presentAppState(snapshot, t);
  const { paused } = snapshot;
  const updateBadge =
    hasPendingUpdate(updateStatus) && updateStatus?.version
      ? t.trayUpdateAvailable(updateStatus.version)
      : null;

  return (
    <div
      className={`flex h-full w-full flex-col justify-between overflow-hidden border border-[var(--card-border)] bg-[var(--tray-bg)] p-2 text-[var(--text-primary)] ${
        isMac ? "rounded-[12px]" : ""
      }`}
    >
      {/* 1. Interactive Status Card with Micro Progress Ring */}
      <button
        type="button"
        onClick={() => void invoke("toggle_pause")}
        className="group relative flex w-full items-center gap-3 overflow-hidden rounded-[10px] border border-[var(--card-border)] bg-[var(--card-bg)] px-3 pt-2.5 pb-3 text-left transition hover:bg-[var(--card-bg-hover)] active:scale-[0.99]"
      >
        <div className="relative flex h-9 w-9 shrink-0 items-center justify-center">
          <SmoothRing
            size={36}
            radius={15}
            strokeWidth={2.4}
            progress={presented.trayProgressFrac}
            activeColor={presented.trayRingColor}
            trackColor="var(--ring-track)"
          />
          <span className="absolute text-[var(--text-primary)] transition group-hover:scale-105">
            {paused ? <Play size={11} fill="currentColor" /> : <Pause size={11} fill="currentColor" />}
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className="truncate text-[12.5px] font-semibold">{presented.trayTitle}</span>
            <span className="font-mono text-[12px] font-medium tabular-nums text-[var(--text-secondary)]">
              {presented.trayTime}
            </span>
          </div>
          <div className="mt-0.5 text-[10.5px] text-[var(--text-tertiary)]">
            {paused ? t.trayClickToResume : t.trayClickToPause}
          </div>
        </div>

        {/* Bottom hairline progress bar */}
        <div className="absolute right-0 bottom-0 left-0 h-[2px] bg-[var(--ring-track)]">
          <div
            className="h-full transition-all duration-700"
            style={{
              width: `${Math.round(presented.trayProgressFrac * 100)}%`,
              background: presented.trayRingColor,
            }}
          />
        </div>
      </button>

      {/* 2. Quick Pair: Rest Now + Reset Timer */}
      <div className="grid grid-cols-2 gap-1.5 pt-1.5">
        <button
          type="button"
          onClick={() => {
            void invoke("hide_tray_menu");
            void invoke("trigger_rest_now", { kind: snapshot.nextBreakKind, trial: false });
          }}
          className="inline-flex h-8 items-center justify-center gap-1.5 rounded-[8px] border border-[var(--card-border)] bg-[var(--card-bg)] text-[11.5px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--card-bg-hover)] active:scale-[0.98]"
        >
          <Sparkles size={12} strokeWidth={1.9} />
          <span>{t.trayRestNow}</span>
        </button>
        <button
          type="button"
          onClick={() => void invoke("reset_timer")}
          className="inline-flex h-8 items-center justify-center gap-1.5 rounded-[8px] border border-[var(--card-border)] bg-[var(--card-bg)] text-[11.5px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--card-bg-hover)] active:scale-[0.98]"
        >
          <RotateCcw size={12} strokeWidth={1.9} />
          <span>{t.trayReset}</span>
        </button>
      </div>

      <div className="my-1.5 h-px bg-[var(--divider)]" />

      {/* 3. Open App / Settings */}
      <div className="flex flex-col gap-0.5">
        <MenuRow
          icon={<Timer size={13.5} strokeWidth={1.85} />}
          label={t.trayOpenApp}
          badge={updateBadge}
          onClick={() =>
            void invoke("open_main_page", { page: updateBadge ? "about" : "home" })
          }
        />
        <MenuRow
          icon={<Settings size={13.5} strokeWidth={1.85} />}
          label={t.traySettings}
          onClick={() => void invoke("open_main_page", { page: "settings" })}
        />
      </div>

      <div className="my-1 h-px bg-[var(--divider)]" />

      {/* 4. Quit */}
      <MenuRow
        icon={<Power size={13.5} strokeWidth={1.85} />}
        label={t.trayQuit}
        danger
        onClick={() => void invoke("quit_app")}
      />
    </div>
  );
}

function MenuRow({
  icon,
  label,
  danger = false,
  badge = null,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  danger?: boolean;
  /** Right-aligned hint with a red dot (e.g. "v0.2.5 available"). */
  badge?: string | null;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-7 w-full items-center gap-2.5 rounded-[7px] px-2.5 text-left text-[12px] font-medium transition ${
        danger
          ? "text-[var(--text-secondary)] hover:bg-[#F54A45]/12 hover:text-[#F54A45]"
          : "text-[var(--text-primary)] hover:bg-[var(--card-bg-hover)]"
      }`}
    >
      <span className={danger ? "opacity-85" : "text-[var(--text-secondary)]"}>{icon}</span>
      <span>{label}</span>
      {badge && (
        <span className="ml-auto inline-flex min-w-0 items-center gap-1 text-[10.5px] text-[var(--text-tertiary)]">
          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#F54A45]" />
          <span className="truncate">{badge}</span>
        </span>
      )}
    </button>
  );
}
