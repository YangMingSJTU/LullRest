import { type MouseEvent, useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { Minus, Moon, Sun, X } from "lucide-react";

import { DebugView } from "../debug/DebugView";
import { useDebugSnapshot } from "../debug/useDebugSnapshot";
import { useAppSnapshot, useSyncTheme } from "../shared/hooks";
import { getMessages, resolveLanguage } from "../shared/i18n";
import { presentAppState } from "../shared/statePresenter";
import { AppConfig, EVENT_NAVIGATE } from "../shared/types";
import { AboutView } from "./AboutView";
import { TopTabButton } from "./components";
import { FocusView } from "./FocusView";
import { SettingsView } from "./SettingsView";

type NavPage = "home" | "settings" | "about" | "debug";

export function App() {
  const [snapshot, setSnapshot] = useAppSnapshot();
  const { debug, setDebug, setDebugMode } = useDebugSnapshot();
  const [page, setPage] = useState<NavPage>("home");
  const [autostart, setAutostart] = useState(false);

  const isDark = useSyncTheme(snapshot?.config.theme ?? "system");

  useEffect(() => {
    if (!debug.enabled && page === "debug") {
      setPage("home");
    }
  }, [debug.enabled, page]);

  useEffect(() => {
    let active = true;
    invoke<string | null>("take_pending_page")
      .then((target) => {
        if (active && (target === "home" || target === "settings" || target === "about")) {
          setPage(target);
        }
      })
      .catch(() => {});

    invoke<boolean>("get_autostart_enabled")
      .then((enabled) => {
        if (active) setAutostart(enabled);
      })
      .catch(() => {});

    const unlistenNavPromise = listen<string>(EVENT_NAVIGATE, (event) => {
      const target = event.payload;
      if (active && (target === "home" || target === "settings" || target === "about")) {
        setPage(target);
      }
    });

    return () => {
      active = false;
      void unlistenNavPromise.then((fn) => fn());
    };
  }, []);

  const lang = useMemo(
    () => resolveLanguage(snapshot?.config.language ?? "system"),
    [snapshot?.config.language],
  );
  const t = useMemo(() => getMessages(lang), [lang]);
  const isMac = useMemo(() => navigator.userAgent.toLowerCase().includes("mac"), []);

  const patchConfig = (patch: Partial<AppConfig>) => {
    if (!snapshot) return;
    const next: AppConfig = { ...snapshot.config, ...patch };
    setSnapshot({ ...snapshot, config: next });
    void invoke("update_config", { config: next });
  };

  const handleToggleAutostart = (next: boolean) => {
    setAutostart(next);
    void invoke<boolean>("set_autostart_enabled", { enabled: next })
      .then((actual) => setAutostart(actual))
      .catch(() => setAutostart(!next));
  };

  const handleBackgroundMouseDown = (e: MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement | null;
    if (!target) return;

    if (
      target.closest(
        "button, input, select, textarea, a, [role='button'], [role='switch'], [data-no-drag]",
      )
    ) {
      return;
    }

    const scrollHost = target.closest(".overflow-y-auto");
    if (scrollHost) {
      const rect = scrollHost.getBoundingClientRect();
      if (e.clientX >= rect.right - 10) {
        return;
      }
    }

    void getCurrentWebviewWindow().startDragging();
  };

  if (!snapshot) {
    return (
      <div className="flex h-full items-center justify-center bg-[var(--win-bg)] text-xs text-[var(--text-tertiary)]">
        LullRest
      </div>
    );
  }

  const presented = presentAppState(snapshot, t);
  const statusPill = (
    <span className="lull-card inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2 py-[2px] text-[10.5px] font-medium text-[var(--text-secondary)]">
      <span
        className="h-1.5 w-1.5 rounded-full"
        style={{
          background: presented.statusDotColor,
          boxShadow: `0 0 7px ${presented.statusDotColor}`,
        }}
      />
      {presented.statusLabel}
    </span>
  );

  return (
    <div
      onMouseDown={handleBackgroundMouseDown}
      className={`relative flex h-full flex-col overflow-hidden bg-[var(--win-bg)] text-[var(--text-primary)] ${
        isMac ? "" : "border border-[var(--card-border)]"
      }`}
    >
      {/* Subtle Ambient Breathing Aura */}
      {(page === "home" || page === "about") && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div
            className="lull-aura-blob"
            style={{
              left: page === "about" ? "50%" : "32%",
              background: `radial-gradient(circle, ${presented.auraColor} 0%, transparent 68%)`,
              animationPlayState: presented.isFrozen ? "paused" : "running",
            }}
          />
        </div>
      )}

      {/* Mathematically Centered Frameless Top Bar */}
      <header
        className={`relative z-10 grid h-[52px] shrink-0 grid-cols-[1fr_auto_1fr] items-center pt-0.5 ${
          isMac ? "pl-[82px] pr-5" : "px-5"
        }`}
      >
        {/* Left: Breathing Emblem + Name (+ Authoritative Status Pill on Windows) */}
        <div className="flex items-center gap-2">
          <div className="lull-card flex h-[26px] w-[26px] items-center justify-center rounded-[8px]">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
              <circle
                cx="12"
                cy="12"
                r="8.5"
                stroke="currentColor"
                strokeOpacity="0.26"
                strokeWidth="1.6"
              />
              <path
                d="M12 3.5A8.5 8.5 0 1 1 5.2 17.1"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <circle cx="12" cy="12" r="2.1" fill="currentColor" />
            </svg>
          </div>
          <span className="shrink-0 whitespace-nowrap text-[13px] font-semibold tracking-tight">
            {t.appName}
          </span>
          {!isMac && statusPill}
        </div>

        {/* Center: Clean 3-Tab Floating Capsule */}
        <nav className="lull-card inline-flex items-center gap-0.5 rounded-full p-[3px]">
          <TopTabButton active={page === "home"} label={t.navFocus} onClick={() => setPage("home")} />
          <TopTabButton
            active={page === "settings"}
            label={t.settingsTitle}
            onClick={() => setPage("settings")}
          />
          <TopTabButton
            active={page === "about"}
            label={t.navAbout}
            onClick={() => setPage("about")}
          />
          {debug.enabled && (
            <TopTabButton
              active={page === "debug"}
              label={t.navDebug}
              onClick={() => setPage("debug")}
            />
          )}
        </nav>

        {/* Right: Quick Theme + Window Controls (or Status Pill on macOS) */}
        <div className="flex items-center justify-end gap-0.5">
          {isMac && <div className="mr-1.5 flex items-center">{statusPill}</div>}
          <button
            type="button"
            onClick={() => patchConfig({ theme: isDark ? "light" : "dark" })}
            title={t.labelTheme}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] transition hover:bg-[var(--btn-ghost-hover)] hover:text-[var(--text-primary)]"
          >
            {isDark ? (
              <Sun size={13.5} strokeWidth={1.85} />
            ) : (
              <Moon size={13.5} strokeWidth={1.85} />
            )}
          </button>
          {!isMac && (
            <>
              <button
                type="button"
                onClick={() => void getCurrentWebviewWindow().minimize()}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] transition hover:bg-[var(--btn-ghost-hover)] hover:text-[var(--text-primary)]"
              >
                <Minus size={13.5} strokeWidth={1.85} />
              </button>
              <button
                type="button"
                onClick={() => void getCurrentWebviewWindow().close()}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] transition hover:bg-[#F54A45] hover:text-white"
              >
                <X size={13.5} strokeWidth={1.85} />
              </button>
            </>
          )}
        </div>
      </header>

      {page === "home" ? (
        <FocusView snapshot={snapshot} presented={presented} t={t} />
      ) : page === "settings" ? (
        <SettingsView
          snapshot={snapshot}
          t={t}
          isMac={isMac}
          autostart={autostart}
          onToggleAutostart={handleToggleAutostart}
          onPatchConfig={patchConfig}
        />
      ) : page === "debug" && debug.enabled ? (
        <DebugView
          snapshot={snapshot}
          debug={debug}
          lang={lang}
          onClearLogs={setDebug}
          onExit={() => {
            setPage("home");
            void setDebugMode(false);
          }}
        />
      ) : (
        <AboutView
          t={t}
          debugEnabled={debug.enabled}
          onUnlockDebug={() => {
            void setDebugMode(true).then((snap) => {
              if (snap?.enabled) {
                setPage("debug");
              }
            });
          }}
        />
      )}
    </div>
  );
}
