import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { ArrowUpRight, Code2, ExternalLink, MessageSquare, RefreshCw } from "lucide-react";

import { Messages } from "../shared/i18n";
import { SettingsCard } from "./components";

const REPO_URL = "https://github.com/YangMingSJTU/LullRest";
const RELEASES_LATEST_URL = "https://github.com/YangMingSJTU/LullRest/releases/latest";
const ISSUES_URL = "https://github.com/YangMingSJTU/LullRest/issues";

type UpdateState =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "upToDate" }
  | { kind: "available"; version: string }
  | { kind: "error" };

function parseSemver(ver: string): number[] {
  return ver
    .replace(/^v/i, "")
    .split(".")
    .map((part) => {
      const num = parseInt(part, 10);
      return Number.isFinite(num) ? num : 0;
    });
}

function isNewerVersion(remoteTag: string, currentVer: string): boolean {
  const remote = parseSemver(remoteTag);
  const current = parseSemver(currentVer);
  const len = Math.max(remote.length, current.length);
  for (let i = 0; i < len; i++) {
    const r = remote[i] ?? 0;
    const c = current[i] ?? 0;
    if (r > c) return true;
    if (r < c) return false;
  }
  return false;
}

export function AboutView({
  t,
  debugEnabled,
  onUnlockDebug,
}: {
  t: Messages;
  debugEnabled: boolean;
  onUnlockDebug: () => void;
}) {
  const [version, setVersion] = useState("0.2.0");
  const [updateState, setUpdateState] = useState<UpdateState>({ kind: "idle" });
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

  const handleUpdateClick = () => {
    if (updateState.kind === "available" || updateState.kind === "error") {
      openUrl(RELEASES_LATEST_URL);
      return;
    }
    if (updateState.kind === "checking") return;

    setUpdateState({ kind: "checking" });
    void invoke<string>("check_latest_version")
      .then((rawTag) => {
        if (!mountedRef.current) return;
        const tag = rawTag.trim();
        if (!tag) throw new Error("Empty tag");
        if (isNewerVersion(tag, version)) {
          setUpdateState({ kind: "available", version: tag.startsWith("v") ? tag : `v${tag}` });
        } else {
          setUpdateState({ kind: "upToDate" });
        }
      })
      .catch((err) => {
        console.warn("[LullRest] Update check failed:", err);
        if (mountedRef.current) {
          setUpdateState({ kind: "error" });
        }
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
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
              <circle
                cx="12"
                cy="12"
                r="8.5"
                stroke="currentColor"
                strokeOpacity="0.25"
                strokeWidth="1.5"
              />
              <path
                d="M12 3.5A8.5 8.5 0 1 1 5.2 17.1"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
              />
              <circle cx="12" cy="12" r="2.2" fill="currentColor" />
            </svg>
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
              onClick={handleUpdateClick}
              className="flex min-h-[48px] w-full items-center justify-between px-4 text-left transition hover:bg-[var(--card-bg-hover)] md:min-h-[42px]"
            >
              <span className="inline-flex items-center gap-2.5 text-[13.5px] text-[var(--text-primary)] md:text-[12.5px]">
                <RefreshCw
                  size={14.5}
                  strokeWidth={1.85}
                  className={`text-[var(--text-secondary)] md:h-3.5 md:w-3.5 ${
                    updateState.kind === "checking" ? "animate-spin" : ""
                  }`}
                />
                <span>{t.aboutCheckUpdate}</span>
              </span>

              <span className="inline-flex items-center gap-1.5 text-[12.5px] md:text-[12px]">
                {updateState.kind === "idle" && (
                  <span className="font-mono text-[12px] text-[var(--text-tertiary)] md:text-[11.5px]">
                    v{version}
                  </span>
                )}
                {updateState.kind === "checking" && (
                  <span className="text-[var(--text-tertiary)]">{t.aboutChecking}</span>
                )}
                {updateState.kind === "upToDate" && (
                  <span className="font-medium text-emerald-600 dark:text-emerald-400">
                    {t.aboutUpToDate}
                  </span>
                )}
                {updateState.kind === "available" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--btn-primary-bg)] px-2.5 py-0.5 text-[11.5px] font-medium text-[var(--btn-primary-text)] md:text-[11px]">
                    <span>{t.aboutUpdateAvailable(updateState.version)}</span>
                    <ExternalLink size={11} />
                  </span>
                )}
                {updateState.kind === "error" && (
                  <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                    <span>{t.aboutUpdateCheckFailed}</span>
                    <ExternalLink size={11.5} />
                  </span>
                )}
              </span>
            </button>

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
