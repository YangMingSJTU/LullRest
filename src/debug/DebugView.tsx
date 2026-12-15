import { useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Check, Copy, Eye, FastForward, FolderOpen, LogOut, Trash2 } from "lucide-react";

import { SectionLabel, SettingsCard } from "../main/components";
import { ResolvedLang } from "../shared/i18n";
import { AppSnapshot, formatMmSs, PlatformCapabilities } from "../shared/types";
import { formatTransitionReason, getDebugMessages } from "./i18n";
import { DebugSnapshot } from "./types";

function KeyValueRow({
  label,
  value,
  title,
  highlight,
}: {
  label: string;
  value: string;
  title?: string;
  highlight?: string;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-[3.5px] text-[11.5px]">
      <span className="shrink-0 text-[var(--text-tertiary)]">{label}</span>
      <span
        title={title ?? value}
        className="truncate text-right font-mono tabular-nums text-[var(--text-primary)]"
        style={highlight ? { color: highlight } : undefined}
      >
        {value}
      </span>
    </div>
  );
}

export function DebugView({
  snapshot,
  debug,
  capabilities,
  lang,
  onClearLogs,
  onExit,
}: {
  snapshot: AppSnapshot;
  debug: DebugSnapshot;
  capabilities: PlatformCapabilities;
  lang: ResolvedLang;
  onClearLogs: (next: DebugSnapshot) => void;
  onExit: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const dm = useMemo(() => getDebugMessages(lang), [lang]);

  const handleFastForwardBreak = () => {
    void invoke("debug_fast_forward", { breakSec: 20, blinkSec: null }).catch(() => {});
  };

  const handleFastForwardBlink = () => {
    void invoke("debug_fast_forward", { breakSec: null, blinkSec: 5 }).catch(() => {});
  };

  const handleOpenDataDir = () => {
    void invoke("debug_open_data_dir").catch(() => {});
  };

  const handleClearLogs = () => {
    void invoke<DebugSnapshot>("debug_clear_logs")
      .then((next) => onClearLogs(next))
      .catch(() => {});
  };

  const handleCopyLogs = () => {
    const text = debug.logs
      .map(
        (entry) =>
          `${entry.time}  ${dm.statusLabels[entry.from]} -> ${dm.statusLabels[entry.to]}  (${formatTransitionReason(entry.reason, lang)})`,
      )
      .join("\n");
    void navigator.clipboard?.writeText(text).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    });
  };

  const breakKindLabel = snapshot.nextBreakKind === "long" ? dm.breakLong : dm.breakShort;
  const fgDisplay = debug.sensors.foregroundTitle || debug.sensors.foregroundClass || "—";
  const fgTooltip =
    debug.sensors.foregroundClass && debug.sensors.foregroundTitle
      ? `[${debug.sensors.foregroundClass}] ${debug.sensors.foregroundTitle}`
      : fgDisplay;

  return (
    <main className="relative z-10 flex flex-1 flex-col items-center justify-start overflow-y-auto px-4 pt-2 pb-5 md:px-6 md:pt-1 md:pb-4">
      <div className="flex w-full max-w-[660px] flex-col gap-3">
        {/* 1. Quick Action Strip */}
        <div className={`grid gap-2 ${capabilities.isMobile ? "grid-cols-3" : "grid-cols-2 md:grid-cols-4"}`}>
          <button
            type="button"
            onClick={handleFastForwardBreak}
            className="lull-card flex items-center justify-center gap-1.5 rounded-[11px] px-3 py-2 text-[12px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--btn-ghost-hover)] active:scale-[0.985]"
          >
            <FastForward size={13} strokeWidth={1.9} className="text-[var(--text-secondary)]" />
            <span>{dm.fastForwardBreak}</span>
          </button>

          <button
            type="button"
            onClick={handleFastForwardBlink}
            className="lull-card flex items-center justify-center gap-1.5 rounded-[11px] px-3 py-2 text-[12px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--btn-ghost-hover)] active:scale-[0.985]"
          >
            <Eye size={13} strokeWidth={1.9} className="text-[var(--text-secondary)]" />
            <span>{dm.fastForwardBlink}</span>
          </button>

          {!capabilities.isMobile && (
            <button
              type="button"
              onClick={handleOpenDataDir}
              className="lull-card flex items-center justify-center gap-1.5 rounded-[11px] px-3 py-2 text-[12px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--btn-ghost-hover)] active:scale-[0.985]"
            >
              <FolderOpen size={13} strokeWidth={1.9} className="text-[var(--text-secondary)]" />
              <span>{dm.openDataDir}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onExit}
            className="lull-card flex items-center justify-center gap-1.5 rounded-[11px] px-3 py-2 text-[12px] font-medium text-[#E5484D] transition hover:bg-[#E5484D]/10 active:scale-[0.985]"
          >
            <LogOut size={13} strokeWidth={1.9} />
            <span>{dm.exit}</span>
          </button>
        </div>

        {/* 2. Streamlined Two-Column Inspector */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <div>
            <SectionLabel text={dm.runtimeTitle} />
            <SettingsCard>
              <div className="px-3.5 py-2.5">
                <KeyValueRow label={dm.labelStatus} value={dm.statusLabels[snapshot.status]} />
                <KeyValueRow
                  label={dm.labelNextBreak}
                  value={`${formatMmSs(snapshot.nextBreakSec)} · ${breakKindLabel}`}
                />
                <KeyValueRow label={dm.labelNextBlink} value={formatMmSs(snapshot.nextBlinkSec)} />
              </div>
            </SettingsCard>
          </div>

          <div>
            <SectionLabel text={dm.sensorsTitle} />
            <SettingsCard>
              <div className="px-3.5 py-2.5">
                <KeyValueRow
                  label={dm.labelFullscreen}
                  value={debug.sensors.fullscreenNow ? dm.fsActive : dm.fsOff}
                  highlight={debug.sensors.fullscreenNow ? "#E68A00" : undefined}
                />
                <KeyValueRow
                  label={dm.labelIdle}
                  value={
                    debug.sensors.screenLocked
                      ? `${debug.sensors.idleSec}s · ${dm.lockedTag}`
                      : `${debug.sensors.idleSec}s`
                  }
                  highlight={debug.sensors.screenLocked ? "#E68A00" : undefined}
                />
                <KeyValueRow label={dm.labelForeground} value={fgDisplay} title={fgTooltip} />
              </div>
            </SettingsCard>
          </div>
        </div>

        {/* 3. Runtime Debug Hotkeys Bar (Desktop only) */}
        {capabilities.supportsGlobalShortcuts && (
          <SettingsCard>
            <div className="flex items-center justify-between gap-3 px-3.5 py-2">
              <span className="text-[11.5px] font-medium text-[var(--text-secondary)]">
                {dm.hotkeysTitle}
              </span>
              <div className="flex items-center gap-2">
                <kbd className="rounded border border-[var(--card-border)] bg-[var(--btn-ghost-hover)] px-1.5 py-[1px] font-mono text-[10.5px] text-[var(--text-primary)]">
                  {debug.debugHotkeyHint}
                </kbd>
                <span className="text-[10.5px] text-[var(--text-tertiary)]">{dm.hotkeyLegend}</span>
              </div>
            </div>
          </SettingsCard>
        )}

        {/* 4. Transition Ring Log */}
        <div>
          <div className="mb-1 flex items-center justify-between px-1">
            <span className="text-[10.5px] font-medium tracking-[0.04em] text-[var(--text-tertiary)]">
              {dm.logsTitle} ({debug.logs.length}/30)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={debug.logs.length === 0}
                onClick={handleCopyLogs}
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-[var(--text-secondary)] transition hover:bg-[var(--btn-ghost-hover)] hover:text-[var(--text-primary)] disabled:opacity-40"
              >
                {copied ? <Check size={11} /> : <Copy size={11} />}
                <span>{copied ? dm.copied : dm.copy}</span>
              </button>
              <button
                type="button"
                disabled={debug.logs.length === 0}
                onClick={handleClearLogs}
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-[var(--text-secondary)] transition hover:bg-[var(--btn-ghost-hover)] hover:text-[var(--text-primary)] disabled:opacity-40"
              >
                <Trash2 size={11} />
                <span>{dm.clear}</span>
              </button>
            </div>
          </div>

          <SettingsCard>
            <div className="h-[164px] overflow-y-auto px-3.5 py-2">
              {debug.logs.length === 0 ? (
                <div className="flex h-full items-center justify-center text-[11px] text-[var(--text-tertiary)]">
                  {dm.emptyLogs}
                </div>
              ) : (
                <div className="space-y-1 font-mono text-[11px] leading-[1.5]">
                  {debug.logs.map((entry, idx) => (
                    <div
                      key={`${entry.time}-${entry.reason}-${idx}`}
                      className="flex items-center gap-2 text-[var(--text-secondary)]"
                    >
                      <span className="shrink-0 text-[var(--text-tertiary)]">{entry.time}</span>
                      <span className="shrink-0 text-[var(--text-primary)]">
                        {dm.statusLabels[entry.from]} → {dm.statusLabels[entry.to]}
                      </span>
                      <span className="truncate text-[var(--text-tertiary)]">
                        · {formatTransitionReason(entry.reason, lang)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </SettingsCard>
        </div>
      </div>
    </main>
  );
}
