import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Pause, Play, Power, Settings, Timer } from "lucide-react";

import { getMessages, resolveLanguage } from "../shared/i18n";
import { AppSnapshot, EVENT_STATE_CHANGED, formatMmSs } from "../shared/types";

export function TrayMenuApp() {
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null);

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

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        void invoke("hide_tray_menu");
      }
    };
    window.addEventListener("keydown", onKeyDown);

    return () => {
      active = false;
      window.removeEventListener("keydown", onKeyDown);
      void unlistenPromise.then((fn) => fn());
    };
  }, []);

  // Follow user's theme setting seamlessly
  useEffect(() => {
    const theme = snapshot?.config.theme ?? "system";
    const media = window.matchMedia("(prefers-color-scheme: dark)");

    const apply = () => {
      const dark = theme === "dark" || (theme === "system" && media.matches);
      document.documentElement.classList.toggle("dark", dark);
    };

    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [snapshot?.config.theme]);

  const lang = useMemo(
    () => resolveLanguage(snapshot?.config.language ?? "system"),
    [snapshot?.config.language],
  );
  const t = useMemo(() => getMessages(lang), [lang]);

  if (!snapshot) {
    return <div className="h-full w-full bg-white dark:bg-[#22242A]" />;
  }

  const { phase, paused, config } = snapshot;

  let statusTitle = snapshot.nextBreakKind === "long" ? t.nextLongBreak : t.nextShortBreak;
  let timeDisplay = formatMmSs(snapshot.nextBreakSec);
  let progressPct = 0;

  if (paused) {
    statusTitle = t.statusPaused;
    timeDisplay =
      snapshot.pauseRemainingSec !== null
        ? formatMmSs(snapshot.pauseRemainingSec)
        : formatMmSs(snapshot.nextBreakSec);
    const total = Math.max(1, config.shortBreakIntervalMin * 60);
    progressPct = Math.max(0, Math.min(100, (snapshot.nextBreakSec / total) * 100));
  } else if (snapshot.suppressReason === "fullscreen") {
    statusTitle = t.statusFullscreenDnd;
    timeDisplay = formatMmSs(snapshot.nextBreakSec);
    const total = Math.max(1, config.shortBreakIntervalMin * 60);
    progressPct = Math.max(0, Math.min(100, (snapshot.nextBreakSec / total) * 100));
  } else if (snapshot.suppressReason === "idle") {
    statusTitle = t.statusIdlePaused;
    timeDisplay = formatMmSs(snapshot.nextBreakSec);
    progressPct = 100;
  } else if (phase.type === "preview") {
    statusTitle = phase.kind === "long" ? t.trayPreviewLong : t.trayPreviewShort;
    timeDisplay = `${phase.remainingSec}s`;
    progressPct = Math.max(
      0,
      Math.min(100, (phase.remainingSec / Math.max(1, phase.totalSec)) * 100),
    );
  } else if (phase.type === "resting") {
    statusTitle = phase.kind === "long" ? t.trayRestingLong : t.trayRestingShort;
    timeDisplay = formatMmSs(phase.remainingSec);
    progressPct = Math.max(
      0,
      Math.min(100, (phase.remainingSec / Math.max(1, phase.totalSec)) * 100),
    );
  } else {
    const total = Math.max(1, config.shortBreakIntervalMin * 60);
    progressPct = Math.max(0, Math.min(100, (snapshot.nextBreakSec / total) * 100));
  }

  return (
    <div className="flex h-full w-full flex-col justify-between border border-[#DEE0E3] bg-white p-1.5 text-[#1F2329] dark:border-white/[0.09] dark:bg-[#22242A] dark:text-[#EBECEF]">
      {/* 1. Interactive Status Card (click directly toggles pause / resume) */}
      <button
        type="button"
        onClick={() => void invoke("toggle_pause")}
        className="group relative flex w-full flex-col overflow-hidden rounded-lg bg-[#F5F6F7] px-3 pt-2.5 pb-3 text-left transition hover:bg-[#ECEEF1] active:scale-[0.99] dark:bg-white/[0.045] dark:hover:bg-white/[0.08]"
      >
        <div className="flex w-full items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  paused ? "bg-amber-500" : "bg-emerald-500"
                }`}
              />
              <span className="truncate text-[12px] font-semibold text-[#1F2329] dark:text-[#EBECEF]">
                {statusTitle}
              </span>
              <span className="font-mono text-[12px] font-medium tabular-nums text-[#646A73] dark:text-[#A6AAB3]">
                {timeDisplay}
              </span>
            </div>
            <div className="mt-0.5 pl-3.5 text-[11px] text-[#8F959E]">
              {paused ? t.trayClickToResume : t.trayClickToPause}
            </div>
          </div>

          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-[#1F2329] shadow-2xs transition group-hover:scale-105 dark:bg-white/[0.1] dark:text-[#EBECEF]">
            {paused ? <Play size={12} fill="currentColor" /> : <Pause size={12} fill="currentColor" />}
          </span>
        </div>

        {/* Thin bottom progress bar */}
        <div className="absolute right-0 bottom-0 left-0 h-[2.5px] bg-black/[0.05] dark:bg-white/[0.07]">
          <div
            className={`h-full transition-all duration-700 ${
              paused ? "bg-amber-500/80" : "bg-[#1F2329]/75 dark:bg-[#EBECEF]/80"
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </button>

      <div className="my-1 h-px bg-[#EBECEF] dark:bg-white/[0.06]" />

      {/* 2 & 3. Open LullRest / Settings */}
      <div className="flex flex-col gap-0.5">
        <MenuRow
          icon={<Timer size={14} strokeWidth={1.85} />}
          label={t.trayOpenApp}
          onClick={() => void invoke("open_main_page", { page: "home" })}
        />
        <MenuRow
          icon={<Settings size={14} strokeWidth={1.85} />}
          label={t.traySettings}
          onClick={() => void invoke("open_main_page", { page: "settings" })}
        />
      </div>

      <div className="my-1 h-px bg-[#EBECEF] dark:bg-white/[0.06]" />

      {/* 4. Quit */}
      <MenuRow
        icon={<Power size={14} strokeWidth={1.85} />}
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
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  danger?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-[12px] font-medium transition ${
        danger
          ? "text-[#646A73] hover:bg-[#F54A45]/10 hover:text-[#F54A45] dark:text-[#989DA8] dark:hover:bg-[#F54A45]/15 dark:hover:text-[#FF6B66]"
          : "text-[#1F2329] hover:bg-[#F2F3F5] dark:text-[#EBECEF] dark:hover:bg-white/[0.07]"
      }`}
    >
      <span className={danger ? "opacity-85" : "text-[#646A73] dark:text-[#989DA8]"}>{icon}</span>
      <span>{label}</span>
    </button>
  );
}
