import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Clock, Eye, PersonStanding, Sparkles, Volume2 } from "lucide-react";

import { playRestEndChime } from "../shared/audio";
import { Messages } from "../shared/i18n";
import {
  AppConfig,
  AppSnapshot,
  captureShortcutFromKeyEvent,
  defaultPauseShortcut,
  formatShortcutParts,
} from "../shared/types";
import {
  PreviewTile,
  SectionLabel,
  SegmentedSelect,
  SettingsCard,
  SwitchControl,
  ToggleRow,
} from "./components";

const DIM_MIN_PCT = 55;
const DIM_MAX_PCT = 100;

function dimPctToConfigPatch(pct: number): Pick<AppConfig, "dimOpacity" | "vignetteIntensity"> {
  const clamped = Math.max(DIM_MIN_PCT, Math.min(DIM_MAX_PCT, Math.round(pct)));
  const ratio = (clamped - DIM_MIN_PCT) / (DIM_MAX_PCT - DIM_MIN_PCT);
  return {
    dimOpacity: Number((clamped / 100).toFixed(2)),
    vignetteIntensity: Number((0.48 + ratio * 0.52).toFixed(2)),
  };
}

export function SettingsView({
  snapshot,
  t,
  isMac,
  autostart,
  onToggleAutostart,
  onPatchConfig,
}: {
  snapshot: AppSnapshot;
  t: Messages;
  isMac: boolean;
  autostart: boolean;
  onToggleAutostart: (next: boolean) => void;
  onPatchConfig: (patch: Partial<AppConfig>) => void;
}) {
  const { config } = snapshot;
  const [recordingShortcut, setRecordingShortcut] = useState(false);
  const [shortcutError, setShortcutError] = useState<string | null>(null);
  const [draggingDimPct, setDraggingDimPct] = useState<number | null>(null);

  useEffect(() => {
    if (!recordingShortcut) return;

    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === "Escape") {
        setRecordingShortcut(false);
        setShortcutError(null);
        return;
      }

      const result = captureShortcutFromKeyEvent(e);
      if (result === null) return;

      if (!result.ok) {
        if (result.reason === "need_modifier") setShortcutError(t.shortcutNeedMod);
        else if (result.reason === "too_many_keys") setShortcutError(t.shortcutTooMany);
        else setShortcutError(t.shortcutUnsupported);
        return;
      }

      setShortcutError(null);
      void invoke<string>("update_pause_shortcut", { shortcut: result.spec })
        .then(() => {
          setRecordingShortcut(false);
          setShortcutError(null);
        })
        .catch(() => {
          setShortcutError(t.shortcutUnavailable);
        });
    };

    const onBlur = () => setRecordingShortcut(false);

    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("blur", onBlur);
    };
  }, [recordingShortcut, t]);

  const savedDimPct = Math.max(
    DIM_MIN_PCT,
    Math.min(DIM_MAX_PCT, Math.round(config.dimOpacity * 100)),
  );
  const dimPct = draggingDimPct ?? savedDimPct;
  const sliderFillPct = ((dimPct - DIM_MIN_PCT) / (DIM_MAX_PCT - DIM_MIN_PCT)) * 100;
  const isPureBlack = dimPct >= 100;

  const commitDimPct = (val: number) => {
    setDraggingDimPct(null);
    onPatchConfig(dimPctToConfigPatch(val));
  };

  const pauseShortcutParts = formatShortcutParts(
    config.pauseShortcut || defaultPauseShortcut(isMac),
    isMac,
  );
  const isCustomPauseShortcut =
    (config.pauseShortcut || defaultPauseShortcut(isMac)).toLowerCase() !==
    defaultPauseShortcut(isMac).toLowerCase();

  const resetPauseShortcutToDefault = () => {
    const def = defaultPauseShortcut(isMac);
    setShortcutError(null);
    setRecordingShortcut(false);
    void invoke<string>("update_pause_shortcut", { shortcut: def }).catch(() => {
      setShortcutError(t.shortcutUnavailable);
    });
  };

  return (
    <main className="relative z-10 flex-1 overflow-y-auto px-7 pt-2 pb-6">
      <div className="space-y-4">
        {/* 1 & 2. Side-by-Side Bento: Dimming Depth Slider + 2x2 Preview Grid */}
        <div className="grid grid-cols-[1.5fr_1fr] gap-3">
          {/* Left: Continuous Dimming Depth Slider + Live Miniature Preview */}
          <div className="flex flex-col">
            <SectionLabel text={t.groupDimming} />
            <div className="lull-card flex h-[90px] items-center gap-3.5 rounded-[13px] px-3.5">
              <div className="dim-live-thumb">
                <div
                  className="absolute inset-0 transition-opacity duration-100"
                  style={{
                    background: isPureBlack
                      ? "#000000"
                      : "radial-gradient(ellipse 68% 68% at 50% 50%, rgb(16, 18, 24) 15%, rgb(4, 5, 8) 100%)",
                    opacity: dimPct / 100,
                  }}
                />
                <div className="dim-live-ring" />
              </div>

              <div className="flex min-w-0 flex-1 items-center gap-3">
                <input
                  type="range"
                  min={DIM_MIN_PCT}
                  max={DIM_MAX_PCT}
                  step={1}
                  value={dimPct}
                  aria-label={t.groupDimming}
                  onChange={(e) => setDraggingDimPct(Number(e.target.value))}
                  onPointerUp={(e) => commitDimPct(Number((e.target as HTMLInputElement).value))}
                  onKeyUp={(e) => commitDimPct(Number((e.target as HTMLInputElement).value))}
                  onBlur={(e) => {
                    if (draggingDimPct !== null) {
                      commitDimPct(Number(e.target.value));
                    }
                  }}
                  className="lull-slider min-w-0 flex-1"
                  style={{
                    background: `linear-gradient(to right, var(--ring-active) 0%, var(--ring-active) ${sliderFillPct}%, var(--ring-track) ${sliderFillPct}%, var(--ring-track) 100%)`,
                  }}
                />

                <div className="flex w-[44px] shrink-0 flex-col items-end justify-center leading-tight">
                  <span className="font-mono text-[13px] font-semibold tabular-nums text-[var(--text-primary)]">
                    {dimPct}%
                  </span>
                  {isPureBlack && (
                    <span className="mt-0.5 text-[9.5px] text-[var(--text-tertiary)]">
                      {t.dimPureBlack}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Right: Isolated 2x2 Preview Grid (trial: true) */}
          <div className="flex flex-col">
            <SectionLabel text={t.groupPreview} />
            <div className="lull-card grid h-[90px] grid-cols-2 grid-rows-2 gap-1.5 rounded-[13px] p-2">
              <PreviewTile
                icon={<Eye size={13} strokeWidth={1.85} />}
                label={t.btnTestBlink}
                onClick={() => void invoke("trigger_blink", { trial: true })}
              />
              <PreviewTile
                icon={<Clock size={13} strokeWidth={1.85} />}
                label={t.btnTestPreview}
                onClick={() => void invoke("trigger_preview", { kind: "short", trial: true })}
              />
              <PreviewTile
                icon={<Sparkles size={13} strokeWidth={1.85} />}
                label={t.btnTestShort}
                onClick={() => void invoke("trigger_rest_now", { kind: "short", trial: true })}
              />
              <PreviewTile
                icon={<PersonStanding size={13} strokeWidth={1.85} />}
                label={t.btnTestLong}
                onClick={() => void invoke("trigger_rest_now", { kind: "long", trial: true })}
              />
            </div>
          </div>
        </div>

        {/* 3. Reminders & Smart DND */}
        <div>
          <SectionLabel text={t.groupReminder} />
          <SettingsCard>
            <ToggleRow
              label={t.labelBlinkEnabled}
              checked={config.blinkEnabled}
              onChange={(v) => onPatchConfig({ blinkEnabled: v })}
            />
            <ToggleRow
              label={t.labelShowCapsule}
              checked={config.showCapsule}
              onChange={(v) => onPatchConfig({ showCapsule: v })}
            />
            <ToggleRow
              label={t.labelFullscreenDnd}
              checked={config.fullscreenDnd}
              onChange={(v) => onPatchConfig({ fullscreenDnd: v })}
            />
            <ToggleRow
              label={t.labelIdleAutoReset}
              checked={config.idleAutoReset}
              onChange={(v) => onPatchConfig({ idleAutoReset: v })}
            />
            <ToggleRow
              label={t.labelStrictMode}
              checked={config.strictMode}
              onChange={(v) => onPatchConfig({ strictMode: v })}
            />
          </SettingsCard>
        </div>

        {/* 4. General */}
        <div>
          <SectionLabel text={t.groupGeneral} />
          <SettingsCard>
            <div className="flex h-[42px] items-center justify-between px-4">
              <span className="text-[12px]">{t.labelSoundEnabled}</span>
              <div className="flex items-center gap-2.5">
                {config.soundEnabled && (
                  <button
                    type="button"
                    onClick={() => playRestEndChime(config.soundVolume)}
                    className="inline-flex h-6 items-center gap-1 rounded-full bg-[var(--btn-ghost-bg)] px-2.5 text-[11px] text-[var(--text-secondary)] transition hover:bg-[var(--btn-ghost-hover)] hover:text-[var(--text-primary)]"
                  >
                    <Volume2 size={11.5} />
                    <span>{t.soundTestBtn}</span>
                  </button>
                )}
                <SwitchControl
                  checked={config.soundEnabled}
                  onChange={(v) => onPatchConfig({ soundEnabled: v })}
                />
              </div>
            </div>
            <ToggleRow label={t.labelAutostart} checked={autostart} onChange={onToggleAutostart} />
            <div className="flex h-[42px] items-center justify-between px-4">
              <span className="text-[12px]">{t.labelLanguage}</span>
              <SegmentedSelect
                value={config.language}
                options={[
                  { value: "system", label: t.optSystem },
                  { value: "zh", label: "中文" },
                  { value: "en", label: "EN" },
                ]}
                onChange={(v) => onPatchConfig({ language: v as AppConfig["language"] })}
              />
            </div>
            <div className="flex h-[42px] items-center justify-between px-4">
              <span className="text-[12px]">{t.labelTheme}</span>
              <SegmentedSelect
                value={config.theme}
                options={[
                  { value: "system", label: t.optSystem },
                  { value: "light", label: t.optLight },
                  { value: "dark", label: t.optDark },
                ]}
                onChange={(v) => onPatchConfig({ theme: v as AppConfig["theme"] })}
              />
            </div>
          </SettingsCard>
        </div>

        {/* 5. Customizable Pause Shortcut (max 3 keys) + Esc */}
        <div>
          <SectionLabel text={t.groupShortcuts} />
          <SettingsCard>
            <div className="px-4 py-2">
              <div className="flex items-center justify-between">
                <span className="text-[12px]">{t.shortcutPause}</span>
                <div className="flex items-center gap-2">
                  {isCustomPauseShortcut && !recordingShortcut && (
                    <button
                      type="button"
                      onClick={resetPauseShortcutToDefault}
                      className="text-[11px] text-[var(--text-tertiary)] transition hover:text-[var(--text-primary)]"
                    >
                      {t.shortcutResetDefault}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setShortcutError(null);
                      setRecordingShortcut((prev) => !prev);
                    }}
                    className={`inline-flex items-center gap-1 rounded-lg px-1.5 py-1 transition ${
                      recordingShortcut
                        ? "bg-[var(--btn-ghost-hover)] ring-1 ring-[var(--ring-active)]"
                        : "hover:bg-[var(--btn-ghost-hover)]"
                    }`}
                  >
                    {recordingShortcut ? (
                      <span className="px-1.5 text-[11px] font-medium text-[var(--text-primary)]">
                        {t.shortcutRecordPrompt}
                      </span>
                    ) : (
                      pauseShortcutParts.map((k) => (
                        <kbd key={k} className="lull-kbd">
                          {k}
                        </kbd>
                      ))
                    )}
                  </button>
                </div>
              </div>
              {shortcutError && (
                <div className="mt-1 text-right text-[11px] text-amber-500">{shortcutError}</div>
              )}
            </div>

            <div className="flex h-[42px] items-center justify-between px-4">
              <span className="text-[12px]">{t.shortcutEsc}</span>
              <kbd className="lull-kbd">Esc</kbd>
            </div>
          </SettingsCard>
        </div>
      </div>
    </main>
  );
}
