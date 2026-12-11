import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import {
  Clock,
  Eye,
  Keyboard,
  Minus,
  Moon,
  Pause,
  PersonStanding,
  Play,
  Settings,
  Sparkles,
  Sun,
  Timer,
  Volume2,
  X,
} from "lucide-react";

import { playRestEndChime } from "../shared/audio";
import { getMessages, resolveLanguage } from "../shared/i18n";
import {
  AppConfig,
  AppSnapshot,
  EVENT_NAVIGATE,
  EVENT_STATE_CHANGED,
  formatMmSs,
} from "../shared/types";

type NavPage = "home" | "settings" | "shortcuts";
type DimLevel = "soft" | "medium" | "deep";

const DIM_LEVELS: Record<DimLevel, { dimOpacity: number; vignetteIntensity: number }> = {
  soft: { dimOpacity: 0.78, vignetteIntensity: 0.55 },
  medium: { dimOpacity: 0.9, vignetteIntensity: 0.78 },
  deep: { dimOpacity: 0.95, vignetteIntensity: 0.95 },
};

function detectDimLevel(cfg: AppConfig): DimLevel {
  if (cfg.dimOpacity <= 0.83) return "soft";
  if (cfg.dimOpacity >= 0.93) return "deep";
  return "medium";
}

const RING_RADIUS = 56;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function formatFocusDuration(sec: number): string {
  const totalMin = Math.floor(sec / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m`;
}

export function App() {
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null);
  const [page, setPage] = useState<NavPage>("home");
  const [autostart, setAutostart] = useState(false);
  const [isDark, setIsDark] = useState(false);

  useEffect(() => {
    let active = true;
    invoke<AppSnapshot>("get_snapshot")
      .then((snap) => {
        if (active) setSnapshot(snap);
      })
      .catch(() => {});

    invoke<string | null>("take_pending_page")
      .then((target) => {
        if (active && (target === "home" || target === "settings" || target === "shortcuts")) {
          setPage(target);
        }
      })
      .catch(() => {});

    invoke<boolean>("get_autostart_enabled")
      .then((enabled) => {
        if (active) setAutostart(enabled);
      })
      .catch(() => {});

    const unlistenStatePromise = listen<AppSnapshot>(EVENT_STATE_CHANGED, (event) => {
      if (active) setSnapshot(event.payload);
    });

    const unlistenNavPromise = listen<string>(EVENT_NAVIGATE, (event) => {
      const target = event.payload;
      if (active && (target === "home" || target === "settings" || target === "shortcuts")) {
        setPage(target);
      }
    });

    return () => {
      active = false;
      void unlistenStatePromise.then((fn) => fn());
      void unlistenNavPromise.then((fn) => fn());
    };
  }, []);

  useEffect(() => {
    const theme = snapshot?.config.theme ?? "system";
    const media = window.matchMedia("(prefers-color-scheme: dark)");

    const apply = () => {
      const dark = theme === "dark" || (theme === "system" && media.matches);
      setIsDark(dark);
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

  const isMac = useMemo(() => navigator.userAgent.toLowerCase().includes("mac"), []);
  const modKeys = useMemo(
    () => (isMac ? ["Cmd", "Opt", "Shift"] : ["Ctrl", "Alt", "Shift"]),
    [isMac],
  );

  const patchConfig = (patch: Partial<AppConfig>) => {
    if (!snapshot) return;
    const next: AppConfig = { ...snapshot.config, ...patch };
    setSnapshot({ ...snapshot, config: next });
    void invoke("update_config", { config: next });
  };

  const toggleQuickTheme = () => {
    patchConfig({ theme: isDark ? "light" : "dark" });
  };

  if (!snapshot) {
    return (
      <div className="flex h-full items-center justify-center bg-[#F5F6F7] text-xs text-[#8F959E] dark:bg-[#16171A]">
        LullRest
      </div>
    );
  }

  const { config, stats } = snapshot;
  const totalCycles = Math.max(1, config.longBreakEveryNShort);
  const breakTotalSec = Math.max(1, config.shortBreakIntervalMin * 60);
  const remainingFrac = Math.max(0, Math.min(1, snapshot.nextBreakSec / breakTotalSec));
  const ringOffset = RING_CIRCUMFERENCE * (1 - remainingFrac);

  const pageTitle =
    page === "home" ? t.appName : page === "settings" ? t.settingsTitle : t.navShortcuts;

  const isSuppressed = snapshot.paused || snapshot.suppressReason !== "none";
  const statusBadgeText = snapshot.paused
    ? t.statusPaused
    : snapshot.suppressReason === "fullscreen"
      ? t.statusFullscreenDnd
      : snapshot.suppressReason === "idle"
        ? t.statusIdlePaused
        : t.statusActive;

  return (
    <div className="flex h-full overflow-hidden border border-[#DEE0E3] bg-[#F5F6F7] text-[#1F2329] dark:border-white/[0.08] dark:bg-[#16171A] dark:text-[#EBECEF]">
      {/* Feishu-style Left Navigation Rail */}
      <aside
        data-tauri-drag-region
        className="flex w-[68px] shrink-0 flex-col items-center justify-between border-r border-[#E5E6EB] bg-[#EFF0F1] py-3.5 dark:border-white/[0.06] dark:bg-[#121316]"
      >
        <div className="flex flex-col items-center gap-4">
          {/* App Emblem */}
          <div className="relative flex h-9 w-9 items-center justify-center rounded-[10px] bg-[#1F2329] shadow-xs dark:bg-[#EBECEF]">
            <span className="h-3.5 w-3.5 rounded-full border-2 border-white dark:border-[#16171A]" />
            <span
              className={`absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[#EFF0F1] dark:ring-[#121316] ${
                isSuppressed ? "bg-amber-500" : "bg-emerald-500"
              }`}
            />
          </div>

          {/* Rail Nav Items */}
          <nav className="flex flex-col items-center gap-1.5">
            <RailButton
              active={page === "home"}
              icon={<Timer size={18} strokeWidth={1.85} />}
              label={t.navFocus}
              onClick={() => setPage("home")}
            />
            <RailButton
              active={page === "settings"}
              icon={<Settings size={18} strokeWidth={1.85} />}
              label={t.settingsTitle}
              onClick={() => setPage("settings")}
            />
            <RailButton
              active={page === "shortcuts"}
              icon={<Keyboard size={18} strokeWidth={1.85} />}
              label={t.navShortcuts}
              onClick={() => setPage("shortcuts")}
            />
          </nav>
        </div>

        {/* Bottom Quick Theme Toggle */}
        <button
          type="button"
          onClick={toggleQuickTheme}
          title={t.labelTheme}
          className="flex h-9 w-9 items-center justify-center rounded-lg text-[#646A73] transition hover:bg-black/[0.06] hover:text-[#1F2329] dark:text-[#8E939E] dark:hover:bg-white/[0.07] dark:hover:text-[#EBECEF]"
        >
          {isDark ? <Sun size={16} strokeWidth={1.85} /> : <Moon size={16} strokeWidth={1.85} />}
        </button>
      </aside>

      {/* Right Main Workspace */}
      <div className="flex min-w-0 flex-1 flex-col bg-[#F5F6F7] dark:bg-[#191A1E]">
        {/* Integrated Frameless Header */}
        <header
          data-tauri-drag-region
          className="flex h-11 shrink-0 items-center justify-between border-b border-[#E5E6EB]/80 bg-white/80 px-5 backdrop-blur-sm dark:border-white/[0.06] dark:bg-[#1E2025]/90"
        >
          <div className="flex items-center gap-2.5" data-tauri-drag-region>
            <h1 className="text-[14px] font-semibold tracking-tight text-[#1F2329] dark:text-[#EBECEF]">
              {pageTitle}
            </h1>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                isSuppressed
                  ? "bg-amber-500/12 text-amber-700 dark:text-amber-300"
                  : "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isSuppressed ? "bg-amber-500" : "bg-emerald-500"
                }`}
              />
              {statusBadgeText}
            </span>
          </div>

          {/* Feishu-style Clean Window Controls */}
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={() => void getCurrentWebviewWindow().minimize()}
              className="flex h-7 w-8 items-center justify-center rounded-md text-[#646A73] transition hover:bg-black/[0.05] hover:text-[#1F2329] dark:text-[#989DA8] dark:hover:bg-white/[0.07] dark:hover:text-white"
            >
              <Minus size={14} strokeWidth={1.8} />
            </button>
            <button
              type="button"
              onClick={() => void getCurrentWebviewWindow().close()}
              className="flex h-7 w-8 items-center justify-center rounded-md text-[#646A73] transition hover:bg-[#F54A45] hover:text-white dark:text-[#989DA8] dark:hover:bg-[#F54A45] dark:hover:text-white"
            >
              <X size={14} strokeWidth={1.8} />
            </button>
          </div>
        </header>

        {/* Page 1: Home / Focus */}
        {page === "home" && (
          <main className="flex flex-1 flex-col gap-3.5 overflow-y-auto p-5">
            {/* Primary Rhythm Card */}
            <section className="flex items-center justify-between gap-6 rounded-xl border border-[#E5E6EB] bg-white px-6 py-5 shadow-[0_1px_2px_rgba(31,35,41,0.03)] dark:border-white/[0.07] dark:bg-[#22242A]">
              {/* Left Progress Ring */}
              <div className="flex items-center gap-6">
                <div className="relative flex h-[126px] w-[126px] shrink-0 items-center justify-center">
                  <svg className="h-[126px] w-[126px] -rotate-90" viewBox="0 0 126 126">
                    <circle
                      cx="63"
                      cy="63"
                      r={RING_RADIUS}
                      fill="none"
                      className="stroke-[#EFF0F1] dark:stroke-white/[0.08]"
                      strokeWidth="4.5"
                    />
                    <circle
                      cx="63"
                      cy="63"
                      r={RING_RADIUS}
                      fill="none"
                      className={
                        snapshot.paused
                          ? "stroke-amber-500 transition-all duration-700"
                          : "stroke-[#1F2329] transition-all duration-700 dark:stroke-[#EBECEF]"
                      }
                      strokeWidth="4.5"
                      strokeLinecap="round"
                      strokeDasharray={RING_CIRCUMFERENCE}
                      strokeDashoffset={ringOffset}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className="font-mono text-[26px] font-medium tracking-tight tabular-nums text-[#1F2329] dark:text-[#EBECEF]">
                      {snapshot.paused && snapshot.pauseRemainingSec !== null
                        ? formatMmSs(snapshot.pauseRemainingSec)
                        : formatMmSs(snapshot.nextBreakSec)}
                    </span>
                    <span className="mt-0.5 text-[11px] text-[#8F959E]">
                      {snapshot.nextBreakKind === "long" ? t.nextLongBreak : t.nextShortBreak}
                    </span>
                  </div>
                </div>

                {/* Middle Status Details */}
                <div className="space-y-3">
                  <div>
                    <div className="text-[15px] font-semibold text-[#1F2329] dark:text-[#EBECEF]">
                      {snapshot.paused
                        ? t.statusPaused
                        : snapshot.nextBreakKind === "long"
                          ? t.nextLongBreak
                          : t.nextShortBreak}
                    </div>
                    {config.blinkEnabled && !snapshot.paused && (
                      <div className="mt-1 flex items-center gap-1.5 text-xs text-[#646A73] dark:text-[#989DA8]">
                        <Eye size={13} />
                        <span className="tabular-nums">
                          {t.nextBlink} · {formatMmSs(snapshot.nextBlinkSec)}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Cycle Indicator Dots */}
                  <div className="flex items-center gap-1.5">
                    {Array.from({ length: totalCycles }).map((_, idx) => (
                      <span
                        key={idx}
                        className={`h-1.5 rounded-full transition-all ${
                          idx < snapshot.shortCycleCount
                            ? "w-5 bg-[#1F2329] dark:bg-[#EBECEF]"
                            : "w-2 bg-[#DEE0E3] dark:bg-white/[0.14]"
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Right Action Stack */}
              <div className="flex flex-col items-end gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void invoke("toggle_pause")}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#1F2329] px-4 text-xs font-medium text-white transition hover:bg-[#373C45] active:scale-[0.98] dark:bg-[#EBECEF] dark:text-[#16171A] dark:hover:bg-white"
                  >
                    {snapshot.paused ? <Play size={13} /> : <Pause size={13} />}
                    <span>{snapshot.paused ? t.btnResume : t.btnPause}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void invoke("trigger_rest_now", { kind: snapshot.nextBreakKind })
                    }
                    className="h-8 rounded-lg border border-[#DEE0E3] bg-white px-3.5 text-xs font-medium text-[#1F2329] transition hover:bg-[#F5F6F7] dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-[#EBECEF] dark:hover:bg-white/[0.09]"
                  >
                    {t.btnRestNow}
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void invoke("pause_for_minutes", { minutes: 30 })}
                    className="h-7 rounded-md bg-[#F2F3F5] px-2.5 text-[11px] font-medium text-[#646A73] transition hover:bg-[#E5E6EB] hover:text-[#1F2329] dark:bg-white/[0.06] dark:text-[#989DA8] dark:hover:bg-white/[0.12] dark:hover:text-[#EBECEF]"
                  >
                    +30m
                  </button>
                  <button
                    type="button"
                    onClick={() => void invoke("pause_for_minutes", { minutes: 60 })}
                    className="h-7 rounded-md bg-[#F2F3F5] px-2.5 text-[11px] font-medium text-[#646A73] transition hover:bg-[#E5E6EB] hover:text-[#1F2329] dark:bg-white/[0.06] dark:text-[#989DA8] dark:hover:bg-white/[0.12] dark:hover:text-[#EBECEF]"
                  >
                    +1h
                  </button>
                </div>
              </div>
            </section>

            {/* Today Stats Card */}
            <section className="grid grid-cols-4 divide-x divide-[#EBECEF] rounded-xl border border-[#E5E6EB] bg-white py-4 shadow-[0_1px_2px_rgba(31,35,41,0.03)] dark:divide-white/[0.06] dark:border-white/[0.07] dark:bg-[#22242A]">
              <StatCell label={t.statFocusTime} value={formatFocusDuration(stats.activeFocusSec)} />
              <StatCell label={t.statShortDone} value={String(stats.shortCompleted)} />
              <StatCell label={t.statLongDone} value={String(stats.longCompleted)} />
              <StatCell label={t.statBlinks} value={String(stats.blinkCount)} />
            </section>

            {/* Quick Trigger Grid */}
            <section className="rounded-xl border border-[#E5E6EB] bg-white p-4 shadow-[0_1px_2px_rgba(31,35,41,0.03)] dark:border-white/[0.07] dark:bg-[#22242A]">
              <div className="mb-3 flex items-center justify-between">
                <span className="text-xs font-medium text-[#646A73] dark:text-[#989DA8]">
                  {t.quickPreviewLabel}
                </span>
                {snapshot.monitorCount > 1 && (
                  <span className="text-[11px] text-[#8F959E]">
                    {t.monitorsShort(snapshot.monitorCount)}
                  </span>
                )}
              </div>
              <div className="grid grid-cols-4 gap-2.5">
                <ActionTile
                  icon={<Eye size={16} strokeWidth={1.8} />}
                  label={t.btnTestBlink}
                  onClick={() => void invoke("trigger_blink")}
                />
                <ActionTile
                  icon={<Clock size={16} strokeWidth={1.8} />}
                  label={t.btnTestPreview}
                  onClick={() => void invoke("trigger_preview", { kind: "short" })}
                />
                <ActionTile
                  icon={<Sparkles size={16} strokeWidth={1.8} />}
                  label={t.btnTestShort}
                  onClick={() => void invoke("trigger_rest_now", { kind: "short" })}
                />
                <ActionTile
                  icon={<PersonStanding size={16} strokeWidth={1.8} />}
                  label={t.btnTestLong}
                  onClick={() => void invoke("trigger_rest_now", { kind: "long" })}
                />
              </div>
            </section>
          </main>
        )}

        {/* Page 2: Pure Slider-Free Scientific Settings */}
        {page === "settings" && (() => {
          const dimLevel = detectDimLevel(config);

          return (
            <main className="flex-1 overflow-y-auto p-5">
              <div className="space-y-4">
                {/* Group 1: Reminders & Smart DND */}
                <div>
                  <div className="mb-1.5 px-1 text-[11px] font-medium text-[#8F959E]">
                    {t.groupReminder}
                  </div>
                  <SettingsCard>
                    <ToggleRow
                      label={t.labelBlinkEnabled}
                      checked={config.blinkEnabled}
                      onChange={(v) => patchConfig({ blinkEnabled: v })}
                    />
                    <ToggleRow
                      label={t.labelStrictMode}
                      checked={config.strictMode}
                      onChange={(v) => patchConfig({ strictMode: v })}
                    />
                    <ToggleRow
                      label={t.labelFullscreenDnd}
                      checked={config.fullscreenDnd}
                      onChange={(v) => patchConfig({ fullscreenDnd: v })}
                    />
                    <ToggleRow
                      label={t.labelIdleAutoReset}
                      checked={config.idleAutoReset}
                      onChange={(v) => patchConfig({ idleAutoReset: v })}
                    />
                  </SettingsCard>
                </div>

                {/* Group 3: Dimming & Cues */}
                <div>
                  <div className="mb-1.5 px-1 text-[11px] font-medium text-[#8F959E]">
                    {t.groupExperience}
                  </div>
                  <SettingsCard>
                    <div className="flex h-12 items-center justify-between px-4">
                      <span className="text-xs font-medium text-[#1F2329] dark:text-[#EBECEF]">
                        {t.labelDimLevel}
                      </span>
                      <div className="flex items-center gap-2">
                        <SegmentedSelect
                          value={dimLevel}
                          options={[
                            { value: "soft", label: t.dimSoft },
                            { value: "medium", label: t.dimMedium },
                            { value: "deep", label: t.dimDeep },
                          ]}
                          onChange={(v) => patchConfig(DIM_LEVELS[v as DimLevel])}
                        />
                        <button
                          type="button"
                          onClick={() => void invoke("trigger_rest_now", { kind: "short" })}
                          className="h-7 rounded-md border border-[#DEE0E3] bg-white px-2.5 text-[11px] font-medium text-[#646A73] transition hover:bg-[#F5F6F7] hover:text-[#1F2329] dark:border-white/[0.1] dark:bg-white/[0.04] dark:text-[#A6AAB3] dark:hover:bg-white/[0.09] dark:hover:text-[#EBECEF]"
                        >
                          {t.previewBtn}
                        </button>
                      </div>
                    </div>

                    <ToggleRow
                      label={t.labelShowCapsule}
                      checked={config.showCapsule}
                      onChange={(v) => patchConfig({ showCapsule: v })}
                    />

                    <div className="flex h-12 items-center justify-between px-4">
                      <span className="text-xs font-medium text-[#1F2329] dark:text-[#EBECEF]">
                        {t.labelSoundEnabled}
                      </span>
                      <div className="flex items-center gap-2.5">
                        {config.soundEnabled && (
                          <button
                            type="button"
                            onClick={() => playRestEndChime(config.soundVolume)}
                            className="flex h-7 w-7 items-center justify-center rounded-md text-[#646A73] transition hover:bg-black/[0.05] hover:text-[#1F2329] dark:text-[#989DA8] dark:hover:bg-white/[0.08] dark:hover:text-[#EBECEF]"
                          >
                            <Volume2 size={14} />
                          </button>
                        )}
                        <SwitchControl
                          checked={config.soundEnabled}
                          onChange={(v) => patchConfig({ soundEnabled: v })}
                        />
                      </div>
                    </div>
                  </SettingsCard>
                </div>

                {/* Group 4: General */}
                <div>
                  <div className="mb-1.5 px-1 text-[11px] font-medium text-[#8F959E]">
                    {t.groupGeneral}
                  </div>
                  <SettingsCard>
                    <ToggleRow
                      label={t.labelAutostart}
                      checked={autostart}
                      onChange={(next) => {
                        setAutostart(next);
                        void invoke<boolean>("set_autostart_enabled", { enabled: next })
                          .then((actual) => setAutostart(actual))
                          .catch(() => setAutostart(!next));
                      }}
                    />
                    <div className="flex h-12 items-center justify-between px-4">
                      <span className="text-xs font-medium text-[#1F2329] dark:text-[#EBECEF]">
                        {t.labelLanguage}
                      </span>
                      <SegmentedSelect
                        value={config.language}
                        options={[
                          { value: "system", label: t.optSystem },
                          { value: "zh", label: "中文" },
                          { value: "en", label: "EN" },
                        ]}
                        onChange={(v) => patchConfig({ language: v as AppConfig["language"] })}
                      />
                    </div>
                    <div className="flex h-12 items-center justify-between px-4">
                      <span className="text-xs font-medium text-[#1F2329] dark:text-[#EBECEF]">
                        {t.labelTheme}
                      </span>
                      <SegmentedSelect
                        value={config.theme}
                        options={[
                          { value: "system", label: t.optSystem },
                          { value: "light", label: t.optLight },
                          { value: "dark", label: t.optDark },
                        ]}
                        onChange={(v) => patchConfig({ theme: v as AppConfig["theme"] })}
                      />
                    </div>
                  </SettingsCard>
                </div>
              </div>
            </main>
          );
        })()}

        {/* Page 3: Shortcuts */}
        {page === "shortcuts" && (
          <main className="flex-1 overflow-y-auto p-5">
            <SettingsCard>
              {[
                { label: t.shortcutBlink, keys: [...modKeys, "1"] },
                { label: t.shortcutShort, keys: [...modKeys, "2"] },
                { label: t.shortcutLong, keys: [...modKeys, "3"] },
                { label: t.shortcutPreview, keys: [...modKeys, "4"] },
                { label: t.shortcutSnooze, keys: [...modKeys, "S"] },
                { label: t.shortcutPause, keys: [...modKeys, "P"] },
                { label: t.shortcutEsc, keys: ["Esc"] },
              ].map((row) => (
                <div key={row.label} className="flex h-12 items-center justify-between px-4">
                  <span className="text-xs font-medium text-[#1F2329] dark:text-[#EBECEF]">
                    {row.label}
                  </span>
                  <div className="flex items-center gap-1">
                    {row.keys.map((k) => (
                      <kbd
                        key={k}
                        className="inline-flex h-6 min-w-6 items-center justify-center rounded-md border border-[#DEE0E3] bg-[#F5F6F7] px-1.5 font-mono text-[11px] font-medium text-[#646A73] shadow-[0_1px_0_rgba(31,35,41,0.05)] dark:border-white/[0.1] dark:bg-[#191A1E] dark:text-[#A6AAB3]"
                      >
                        {k}
                      </kbd>
                    ))}
                  </div>
                </div>
              ))}
            </SettingsCard>
          </main>
        )}
      </div>
    </div>
  );
}

function RailButton({
  active,
  icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-[52px] flex-col items-center gap-1 rounded-[10px] py-2 transition ${
        active
          ? "bg-white text-[#1F2329] shadow-[0_1px_3px_rgba(31,35,41,0.08)] dark:bg-[#25272E] dark:text-[#EBECEF]"
          : "text-[#646A73] hover:bg-black/[0.045] hover:text-[#1F2329] dark:text-[#8E939E] dark:hover:bg-white/[0.05] dark:hover:text-[#EBECEF]"
      }`}
    >
      {icon}
      <span className="text-[10px] font-medium leading-none">{label}</span>
    </button>
  );
}

function StatCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col items-center justify-center px-2">
      <span className="font-mono text-lg font-semibold tabular-nums text-[#1F2329] dark:text-[#EBECEF]">
        {value}
      </span>
      <span className="mt-0.5 text-[11px] text-[#8F959E]">{label}</span>
    </div>
  );
}

function ActionTile({
  icon,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-[#EBECEF] bg-[#F8F9FA] py-3 text-[#1F2329] transition hover:border-[#D0D3D6] hover:bg-[#F0F1F4] active:scale-[0.98] dark:border-white/[0.06] dark:bg-white/[0.03] dark:text-[#EBECEF] dark:hover:border-white/[0.12] dark:hover:bg-white/[0.07]"
    >
      <span className="text-[#646A73] dark:text-[#A6AAB3]">{icon}</span>
      <span className="text-xs font-medium">{label}</span>
    </button>
  );
}

function SettingsCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="divide-y divide-[#EBECEF] overflow-hidden rounded-xl border border-[#E5E6EB] bg-white shadow-[0_1px_2px_rgba(31,35,41,0.03)] dark:divide-white/[0.06] dark:border-white/[0.07] dark:bg-[#22242A]">
      {children}
    </div>
  );
}

function SwitchControl({
  checked,
  onChange,
}: {
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`relative h-[22px] w-[38px] rounded-full transition-colors ${
        checked ? "bg-[#1F2329] dark:bg-[#EBECEF]" : "bg-[#D0D3D6] dark:bg-white/[0.16]"
      }`}
    >
      <span
        className={`block h-4 w-4 rounded-full bg-white shadow-xs transition-transform dark:bg-[#16171A] ${
          checked ? "translate-x-[19px]" : "translate-x-[3px]"
        }`}
      />
    </button>
  );
}

function ToggleRow({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <div className="flex h-12 items-center justify-between px-4">
      <span className="text-xs font-medium text-[#1F2329] dark:text-[#EBECEF]">{label}</span>
      <SwitchControl checked={checked} onChange={onChange} />
    </div>
  );
}

function SegmentedSelect({
  value,
  options,
  onChange,
}: {
  value: string;
  options: Array<{ value: string; label: string }>;
  onChange: (val: string) => void;
}) {
  return (
    <div className="inline-flex rounded-lg bg-[#F0F1F4] p-0.5 dark:bg-white/[0.06]">
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
              active
                ? "bg-white text-[#1F2329] shadow-2xs dark:bg-[#2F323B] dark:text-[#EBECEF]"
                : "text-[#646A73] hover:text-[#1F2329] dark:text-[#989DA8] dark:hover:text-[#EBECEF]"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
