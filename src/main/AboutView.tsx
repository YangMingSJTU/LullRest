import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  ArrowUpRight,
  Code2,
  Download,
  ExternalLink,
  MessageSquare,
  RefreshCw,
  RotateCw,
} from "lucide-react";

import { Messages } from "../shared/i18n";
import { hasPendingUpdate, UpdateStatus } from "../shared/types";
import { BrandMark, SettingsCard } from "./components";

const REPO_URL = "https://github.com/YangMingSJTU/LullRest";
const RELEASES_LATEST_URL = "https://github.com/YangMingSJTU/LullRest/releases/latest";
const ANDROID_APK_URL =
  "https://github.com/YangMingSJTU/LullRest/releases/latest/download/LullRest-Android-arm64.apk";
const ISSUES_URL = "https://github.com/YangMingSJTU/LullRest/issues";

/** Release notes come from CHANGELOG Markdown; render as plain lines. */
function plainNotes(md: string): string {
  return md
    .split(/\r?\n/)
    .map((line) => line.replace(/^#{1,6}\s*/, "").replace(/\*\*(.+?)\*\*/g, "$1"))
    .join("\n")
    .trim();
}

export function AboutView({
  t,
  debugEnabled,
  onUnlockDebug,
  update,
  isResting,
}: {
  t: Messages;
  debugEnabled: boolean;
  onUnlockDebug: () => void;
  update: UpdateStatus | null;
  isResting: boolean;
}) {
  const [version, setVersion] = useState("0.2.5");
  const [actionError, setActionError] = useState(false);
  const tapCountRef = useRef(0);
  const lastTapMsRef = useRef(0);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    invoke<string>("get_app_version")
      .then((ver) => {
        if (mountedRef.current && ver) setVersion(ver);
      })
      .catch(() => {});
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const handleVersionTap = () => {
    if (debugEnabled) return;
    const now = Date.now();
    if (now - lastTapMsRef.current > 1500) {
      tapCountRef.current = 0;
    }
    lastTapMsRef.current = now;
    const next = tapCountRef.current + 1;
    tapCountRef.current = next;

    if (next >= 5) {
      tapCountRef.current = 0;
      onUnlockDebug();
    }
  };

  const openUrl = (url: string) => {
    void invoke("open_external_url", { url }).catch(() => {});
  };

  const phase = update?.phase ?? "idle";
  const pending = hasPendingUpdate(update);
  const newVersion = update?.version ? `v${update.version}` : "";
  const pct =
    update && update.total && update.total > 0
      ? Math.min(100, Math.round((update.downloaded / update.total) * 100))
      : null;

  const handleCheckClick = () => {
    if (phase === "checking" || pending) return;
    if (phase === "error") {
      openUrl(RELEASES_LATEST_URL);
      return;
    }
    setActionError(false);
    void invoke("check_for_update").catch(() => {});
  };

  const handleUpdateNow = () => {
    setActionError(false);
    if (update && !update.inAppInstall) {
      openUrl(ANDROID_APK_URL);
      return;
    }
    void invoke("download_update").catch(() => setActionError(true));
  };

  const handleInstall = () => {
    if (isResting) return;
    setActionError(false);
    void invoke("install_update").catch(() => {
      if (mountedRef.current) setActionError(true);
    });
  };

  const rhythmCards = [
    {
      val: t.aboutRhythmBlinkVal,
      label: t.aboutRhythmBlinkLabel,
      note: t.aboutRhythmBlinkNote,
      journal: "NEJM '93",
      tone: "var(--blink-ring-active)",
      url: "https://pubmed.ncbi.nlm.nih.gov/8426634/",
      paperTitle: "Tsubota & Nakamori (1993) — Dry eyes and video display terminals, NEJM",
    },
    {
      val: t.aboutRhythmShortVal,
      label: t.aboutRhythmShortLabel,
      note: t.aboutRhythmShortNote,
      journal: "CLAE '23",
      tone: "var(--accent-active)",
      url: "https://pubmed.ncbi.nlm.nih.gov/35963776/",
      paperTitle:
        "Talens-Estarelles et al. (2023) — Testing the 20-20-20 rule, Contact Lens & Anterior Eye",
    },
    {
      val: t.aboutRhythmLongVal,
      label: t.aboutRhythmLongLabel,
      note: t.aboutRhythmLongNote,
      journal: "MSSE '23",
      tone: "var(--accent-long)",
      url: "https://pubmed.ncbi.nlm.nih.gov/36728338/",
      paperTitle:
        "Duran & Diaz et al. (2023) — Breaking Up Prolonged Sitting, Med Sci Sports Exerc",
    },
  ];

  return (
    <main className="relative z-10 flex flex-1 flex-col items-center justify-start overflow-y-auto px-4 pt-3 pb-6 md:justify-center md:px-7 md:pt-1 md:pb-5">
      <div className="flex w-full max-w-[468px] flex-col items-center gap-3.5">
        {/* 1. Centered Brand Identity */}
        <div className="flex flex-col items-center text-center">
          <div className="lull-card mb-2 flex h-11 w-11 items-center justify-center rounded-[14px]">
            <BrandMark className="h-[24px] w-[24px]" />
          </div>

          <div className="flex items-center gap-2">
            <h1 className="text-[18.5px] font-semibold tracking-tight text-[var(--text-primary)] md:text-[17px]">
              轻息 · LullRest
            </h1>
            <span
              data-no-drag
              onClick={handleVersionTap}
              className="lull-card select-none rounded-full px-2.5 py-[2px] font-mono text-[11.5px] font-medium text-[var(--text-secondary)] md:px-2 md:py-[1.5px] md:text-[11px]"
            >
              v{version}
            </span>
            <span className="lull-card rounded-full px-2.5 py-[2px] font-mono text-[11px] text-[var(--text-tertiary)] md:px-2 md:py-[1.5px] md:text-[10.5px]">
              MIT
            </span>
          </div>

          <p className="mt-1.5 text-[13.5px] text-[var(--text-secondary)] md:mt-1 md:text-[12.5px]">{t.aboutSlogan}</p>
        </div>

        {/* 2. Evidence-Backed Scientific Rhythm Card */}
        <div className="w-full">
          <SettingsCard>
            {rhythmCards.map((card) => (
              <button
                key={card.journal}
                type="button"
                onClick={() => openUrl(card.url)}
                title={card.paperTitle}
                className="group flex min-h-[46px] w-full items-center justify-between gap-2 px-4 py-2 text-left transition hover:bg-[var(--card-bg-hover)] md:min-h-[40px] md:py-1.5"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full"
                    style={{
                      background: card.tone,
                      boxShadow: `0 0 6px ${card.tone}`,
                    }}
                  />
                  <span className="w-[74px] shrink-0 font-mono text-[12.5px] font-semibold tabular-nums text-[var(--text-primary)] md:w-[68px] md:text-[12px]">
                    {card.val}
                  </span>
                  <span className="shrink-0 text-[13.5px] font-medium text-[var(--text-primary)] md:text-[12.5px]">
                    {card.label}
                  </span>
                  <span className="truncate text-[12px] text-[var(--text-tertiary)] md:text-[11.5px]">
                    · {card.note}
                  </span>
                </span>

                <span className="inline-flex shrink-0 items-center gap-1 font-mono text-[11.5px] text-[var(--text-tertiary)] transition group-hover:text-[var(--text-secondary)] md:text-[11px]">
                  <span>{card.journal}</span>
                  <ArrowUpRight
                    size={12}
                    className="transition-transform group-hover:translate-x-[1px] group-hover:-translate-y-[1px]"
                  />
                </span>
              </button>
            ))}
          </SettingsCard>
        </div>

        {/* 3. Update Check & Repository Links */}
        <div className="w-full">
          <SettingsCard>
            <button
              type="button"
              onClick={handleCheckClick}
              className="flex min-h-[48px] w-full items-center justify-between px-4 text-left transition hover:bg-[var(--card-bg-hover)] md:min-h-[42px]"
            >
              <span className="inline-flex items-center gap-2.5 text-[13.5px] text-[var(--text-primary)] md:text-[12.5px]">
                <RefreshCw
                  size={14.5}
                  strokeWidth={1.85}
                  className={`text-[var(--text-secondary)] md:h-3.5 md:w-3.5 ${
                    phase === "checking" ? "animate-spin" : ""
                  }`}
                />
                <span>{t.aboutCheckUpdate}</span>
              </span>

              <span className="inline-flex items-center gap-1.5 text-[12.5px] md:text-[12px]">
                {phase === "idle" && (
                  <span className="font-mono text-[12px] text-[var(--text-tertiary)] md:text-[11.5px]">
                    v{version}
                  </span>
                )}
                {phase === "checking" && (
                  <span className="text-[var(--text-tertiary)]">{t.aboutChecking}</span>
                )}
                {phase === "upToDate" && (
                  <span className="font-medium text-emerald-600 dark:text-emerald-400">
                    {t.aboutUpToDate}
                  </span>
                )}
                {pending && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--btn-primary-bg)] px-2.5 py-0.5 text-[11.5px] font-medium text-[var(--btn-primary-text)] md:text-[11px]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#F54A45]" />
                    <span>{t.aboutUpdateAvailable(newVersion)}</span>
                  </span>
                )}
                {phase === "error" && !pending && (
                  <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                    <span>{t.aboutUpdateCheckFailed}</span>
                    <ExternalLink size={11.5} />
                  </span>
                )}
              </span>
            </button>

            {pending && update && (
              <div className="flex flex-col gap-2.5 px-4 pt-1 pb-3.5">
                {update.notes && (
                  <div>
                    <div className="mb-1 text-[11.5px] font-medium text-[var(--text-tertiary)] md:text-[11px]">
                      {t.aboutWhatsNew}
                    </div>
                    <div className="max-h-[120px] overflow-y-auto whitespace-pre-line text-[12.5px] leading-relaxed text-[var(--text-secondary)] md:text-[12px]">
                      {plainNotes(update.notes)}
                    </div>
                  </div>
                )}

                {phase === "downloading" && (
                  <div className="flex flex-col gap-1.5">
                    <div className="h-[4px] w-full overflow-hidden rounded-full bg-[var(--ring-track)]">
                      <div
                        className="h-full rounded-full bg-[var(--btn-primary-bg)] transition-[width] duration-200"
                        style={{ width: `${pct ?? 8}%` }}
                      />
                    </div>
                    <span className="text-[12px] text-[var(--text-tertiary)] md:text-[11.5px]">
                      {t.aboutDownloading(pct)}
                    </span>
                  </div>
                )}

                {(phase === "error" || actionError) && (
                  <span className="text-[12px] text-[#F54A45] md:text-[11.5px]">
                    {t.aboutUpdateFailed}
                  </span>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  {phase === "available" && (
                    <button
                      type="button"
                      onClick={handleUpdateNow}
                      className="lull-btn-primary inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium md:py-1 md:text-[12px]"
                    >
                      <Download size={13} strokeWidth={2} />
                      <span>{update.inAppInstall ? t.aboutUpdateNow : t.aboutDownloadApk}</span>
                    </button>
                  )}
                  {phase === "ready" && (
                    <button
                      type="button"
                      onClick={handleInstall}
                      disabled={isResting}
                      className="lull-btn-primary inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium disabled:cursor-not-allowed disabled:opacity-50 md:py-1 md:text-[12px]"
                    >
                      <RotateCw size={13} strokeWidth={2} />
                      <span>{t.aboutInstallRestart}</span>
                    </button>
                  )}
                  {phase === "ready" && isResting && (
                    <span className="text-[12px] text-[var(--text-tertiary)] md:text-[11.5px]">
                      {t.aboutInstallAfterBreak}
                    </span>
                  )}
                  {phase === "installing" && (
                    <span className="text-[12px] text-[var(--text-tertiary)] md:text-[11.5px]">
                      {t.aboutInstalling}
                    </span>
                  )}
                  {phase === "error" && (
                    <button
                      type="button"
                      onClick={handleUpdateNow}
                      className="lull-btn-primary inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium md:py-1 md:text-[12px]"
                    >
                      <RotateCw size={13} strokeWidth={2} />
                      <span>{t.aboutRetry}</span>
                    </button>
                  )}
                  {(phase === "error" || actionError) && (
                    <button
                      type="button"
                      onClick={() => openUrl(RELEASES_LATEST_URL)}
                      className="inline-flex items-center gap-1 text-[12px] text-[var(--text-secondary)] underline-offset-2 hover:underline md:text-[11.5px]"
                    >
                      <span>{t.aboutBrowserDownload}</span>
                      <ExternalLink size={11} />
                    </button>
                  )}
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => openUrl(REPO_URL)}
              className="flex min-h-[48px] w-full items-center justify-between px-4 text-left transition hover:bg-[var(--card-bg-hover)] md:min-h-[42px]"
            >
              <span className="inline-flex items-center gap-2.5 text-[13.5px] text-[var(--text-primary)] md:text-[12.5px]">
                <Code2 size={14.5} strokeWidth={1.85} className="text-[var(--text-secondary)] md:h-3.5 md:w-3.5" />
                <span>{t.aboutGithub}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono text-[12px] text-[var(--text-tertiary)] md:text-[11.5px]">
                <span>YangMingSJTU/LullRest</span>
                <ExternalLink size={12} />
              </span>
            </button>

            <button
              type="button"
              onClick={() => openUrl(ISSUES_URL)}
              className="flex min-h-[48px] w-full items-center justify-between px-4 text-left transition hover:bg-[var(--card-bg-hover)] md:min-h-[42px]"
            >
              <span className="inline-flex items-center gap-2.5 text-[13.5px] text-[var(--text-primary)] md:text-[12.5px]">
                <MessageSquare
                  size={14.5}
                  strokeWidth={1.85}
                  className="text-[var(--text-secondary)] md:h-3.5 md:w-3.5"
                />
                <span>{t.aboutFeedback}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono text-[12px] text-[var(--text-tertiary)] md:text-[11.5px]">
                <span>Issues</span>
                <ExternalLink size={12} />
              </span>
            </button>
          </SettingsCard>
        </div>

        {/* 4. Subtle License Footer */}
        <div className="text-[11.5px] text-[var(--text-tertiary)] md:text-[11px]">{t.aboutLicenseFooter}</div>
      </div>
    </main>
  );
}
