import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Code2, ExternalLink, MessageSquare, RefreshCw } from "lucide-react";

import { Messages } from "../shared/i18n";
import { SettingsCard } from "./components";

const REPO_URL = "https://github.com/YangMingSJTU/LullRest";
const RELEASES_LATEST_URL = "https://github.com/YangMingSJTU/LullRest/releases/latest";
const ISSUES_URL = "https://github.com/YangMingSJTU/LullRest/issues";
const GITHUB_LATEST_API = "https://api.github.com/repos/YangMingSJTU/LullRest/releases/latest";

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
  const [version, setVersion] = useState("0.1.2");
  const [updateState, setUpdateState] = useState<UpdateState>({ kind: "idle" });
  const tapCountRef = useRef(0);
  const lastTapMsRef = useRef(0);

  useEffect(() => {
    let active = true;
    invoke<string>("get_app_version")
      .then((ver) => {
        if (active && ver) setVersion(ver);
      })
      .catch(() => {});
    return () => {
      active = false;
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
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 8000);

    void fetch(GITHUB_LATEST_API, {
      headers: { Accept: "application/vnd.github+json" },
      signal: controller.signal,
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { tag_name?: string };
        const tag = data.tag_name?.trim();
        if (!tag) throw new Error("Missing tag_name");
        if (isNewerVersion(tag, version)) {
          setUpdateState({ kind: "available", version: tag.startsWith("v") ? tag : `v${tag}` });
        } else {
          setUpdateState({ kind: "upToDate" });
        }
      })
      .catch(() => {
        setUpdateState({ kind: "error" });
      })
      .finally(() => {
        window.clearTimeout(timer);
      });
  };

  const rhythmCards = [
    { val: t.aboutRhythmBlinkVal, label: t.aboutRhythmBlinkLabel },
    { val: t.aboutRhythmShortVal, label: t.aboutRhythmShortLabel },
    { val: t.aboutRhythmLongVal, label: t.aboutRhythmLongLabel },
  ];

  return (
    <main className="relative z-10 flex flex-1 flex-col items-center justify-center overflow-y-auto px-7 pt-1 pb-5">
      <div className="flex w-full max-w-[468px] flex-col items-center gap-4">
        {/* 1. Centered Brand Identity */}
        <div className="flex flex-col items-center text-center">
          <div className="lull-card mb-2.5 flex h-12 w-12 items-center justify-center rounded-[15px]">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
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
            <h1 className="text-[16.5px] font-semibold tracking-tight text-[var(--text-primary)]">
              轻息 · LullRest
            </h1>
            <span
              data-no-drag
              onClick={handleVersionTap}
              className="lull-card select-none rounded-full px-2 py-[1.5px] font-mono text-[10.5px] font-medium text-[var(--text-secondary)]"
            >
              v{version}
            </span>
            <span className="lull-card rounded-full px-2 py-[1.5px] font-mono text-[10px] text-[var(--text-tertiary)]">
              MIT
            </span>
          </div>

          <p className="mt-1 text-[12px] text-[var(--text-secondary)]">{t.aboutSlogan}</p>
        </div>

        {/* 2. Three Scientific Rhythm Micro-Cards */}
        <div className="grid w-full grid-cols-3 gap-2.5">
          {rhythmCards.map((card) => (
            <div
              key={card.label}
              className="lull-card flex flex-col items-center justify-center rounded-[12px] px-3 py-2.5 text-center"
            >
              <span className="font-mono text-[13px] font-semibold tabular-nums text-[var(--text-primary)]">
                {card.val}
              </span>
              <span className="mt-0.5 text-[10.5px] text-[var(--text-tertiary)]">{card.label}</span>
            </div>
          ))}
        </div>

        {/* 3. Update Check & Repository Links */}
        <div className="w-full">
          <SettingsCard>
            <button
              type="button"
              onClick={handleUpdateClick}
              className="flex h-[42px] w-full items-center justify-between px-4 text-left transition hover:bg-[var(--card-bg-hover)]"
            >
              <span className="inline-flex items-center gap-2.5 text-[12px] text-[var(--text-primary)]">
                <RefreshCw
                  size={13.5}
                  strokeWidth={1.85}
                  className={`text-[var(--text-secondary)] ${
                    updateState.kind === "checking" ? "animate-spin" : ""
                  }`}
                />
                <span>{t.aboutCheckUpdate}</span>
              </span>

              <span className="inline-flex items-center gap-1.5 text-[11.5px]">
                {updateState.kind === "idle" && (
                  <span className="font-mono text-[11px] text-[var(--text-tertiary)]">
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
                  <span className="inline-flex items-center gap-1 rounded-full bg-[var(--btn-primary-bg)] px-2.5 py-0.5 text-[10.5px] font-medium text-[var(--btn-primary-text)]">
                    <span>{t.aboutUpdateAvailable(updateState.version)}</span>
                    <ExternalLink size={10.5} />
                  </span>
                )}
                {updateState.kind === "error" && (
                  <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                    <span>{t.aboutUpdateCheckFailed}</span>
                    <ExternalLink size={11} />
                  </span>
                )}
              </span>
            </button>

            <button
              type="button"
              onClick={() => openUrl(REPO_URL)}
              className="flex h-[42px] w-full items-center justify-between px-4 text-left transition hover:bg-[var(--card-bg-hover)]"
            >
              <span className="inline-flex items-center gap-2.5 text-[12px] text-[var(--text-primary)]">
                <Code2 size={13.5} strokeWidth={1.85} className="text-[var(--text-secondary)]" />
                <span>{t.aboutGithub}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--text-tertiary)]">
                <span>YangMingSJTU/LullRest</span>
                <ExternalLink size={11.5} />
              </span>
            </button>

            <button
              type="button"
              onClick={() => openUrl(ISSUES_URL)}
              className="flex h-[42px] w-full items-center justify-between px-4 text-left transition hover:bg-[var(--card-bg-hover)]"
            >
              <span className="inline-flex items-center gap-2.5 text-[12px] text-[var(--text-primary)]">
                <MessageSquare
                  size={13.5}
                  strokeWidth={1.85}
                  className="text-[var(--text-secondary)]"
                />
                <span>{t.aboutFeedback}</span>
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[var(--text-tertiary)]">
                <span>Issues</span>
                <ExternalLink size={11.5} />
              </span>
            </button>
          </SettingsCard>
        </div>

        {/* 4. Subtle License Footer */}
        <div className="text-[10.5px] text-[var(--text-tertiary)]">{t.aboutLicenseFooter}</div>
      </div>
    </main>
  );
}
