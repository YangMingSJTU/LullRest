import { type MouseEvent, useCallback, useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { Minus, Moon, ShieldAlert, Sparkles, Sun, X } from "lucide-react";

import { DebugView } from "../debug/DebugView";
import { useDebugSnapshot } from "../debug/useDebugSnapshot";
import { CapsuleBar } from "../shared/CapsuleBar";
import {
  useAppSnapshot,
  usePlatformCapabilities,
  useSyncTheme,
  useUpdateStatus,
} from "../shared/hooks";
import { getMessages, resolveLanguage } from "../shared/i18n";
import { OverlayStage } from "../shared/OverlayStage";
import { presentAppState } from "../shared/statePresenter";
import {
  AppConfig,
  EVENT_NAVIGATE,
  EVENT_PERMISSIONS_CHANGED,
  hasPendingUpdate,
  MobilePermissions,
} from "../shared/types";
import { AboutView } from "./AboutView";
import { BrandMark, TopTabButton } from "./components";
import { FocusView } from "./FocusView";
import { OnboardingView } from "./OnboardingView";
import { SettingsView } from "./SettingsView";

type NavPage = "home" | "settings" | "about" | "debug";

export function App() {
  const [snapshot, setSnapshot] = useAppSnapshot();
  const capabilities = usePlatformCapabilities();
  const { debug, setDebug, setDebugMode } = useDebugSnapshot();
  const [page, setPage] = useState<NavPage>("home");
  const [autostart, setAutostart] = useState(false);
  const [mobilePerms, setMobilePerms] = useState<MobilePermissions | null>(null);
  const [updateStatus] = useUpdateStatus();

  const isDark = useSyncTheme(snapshot?.config.theme ?? "system");

  useEffect(() => {
    if (!capabilities.isMobile) return;
    void invoke("plugin:lullrest-mobile|set_system_bars_theme", { isDark }).catch(() => {});
  }, [capabilities.isMobile, isDark]);

  const refreshMobilePerms = useCallback(() => {
    if (!capabilities.isMobile) return;
    invoke<MobilePermissions>("get_mobile_permissions")
      .then((res) => {
        setMobilePerms(res);
        const root = document.documentElement;
        if (root) {
          if (typeof res.safeTopPx === "number" && res.safeTopPx > 0) {
            root.style.setProperty("--safe-top", `${res.safeTopPx}px`);
          }
          if (typeof res.safeBottomPx === "number" && res.safeBottomPx > 0) {
            root.style.setProperty("--safe-bottom", `${res.safeBottomPx}px`);
          }
          if (typeof res.safeLeftPx === "number") {
            root.style.setProperty("--safe-left", `${res.safeLeftPx}px`);
          }
          if (typeof res.safeRightPx === "number") {
            root.style.setProperty("--safe-right", `${res.safeRightPx}px`);
          }
        }
      })
      .catch(() => {});
  }, [capabilities.isMobile]);

  useEffect(() => {
    if (!debug.enabled && page === "debug") {
      setPage("home");
    }
  }, [debug.enabled, page]);

  useEffect(() => {
    refreshMobilePerms();
    if (!capabilities.isMobile) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        refreshMobilePerms();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", refreshMobilePerms);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", refreshMobilePerms);
    };
  }, [capabilities.isMobile, refreshMobilePerms, snapshot?.config.mobileOverlayEnabled]);

  useEffect(() => {
    let active = true;
    if (capabilities.supportsMultiWindow) {
      invoke<string | null>("take_pending_page")
        .then((target) => {
          if (active && (target === "home" || target === "settings" || target === "about")) {
            setPage(target);
          }
        })
        .catch(() => {});
    }

    if (capabilities.supportsAutostart) {
      invoke<boolean>("get_autostart_enabled")
        .then((enabled) => {
          if (active) setAutostart(enabled);
        })
        .catch(() => {});
    }

    const unlistenNavPromise = listen<string>(EVENT_NAVIGATE, (event) => {
      const target = event.payload;
      if (active && (target === "home" || target === "settings" || target === "about")) {
        setPage(target);
      }
    });

    const unlistenPermsPromise = listen(EVENT_PERMISSIONS_CHANGED, () => {
      if (active) {
        refreshMobilePerms();
      }
    });

    return () => {
      active = false;
      void unlistenNavPromise.then((fn) => fn());
      void unlistenPermsPromise.then((fn) => fn());
    };
  }, [capabilities.supportsAutostart, capabilities.supportsMultiWindow, refreshMobilePerms]);

  const lang = useMemo(
    () => resolveLanguage(snapshot?.config.language ?? "system"),
    [snapshot?.config.language],
  );
  const t = useMemo(() => getMessages(lang), [lang]);
  const isMac = useMemo(
    () => capabilities.platform === "macos",
    [capabilities.platform],
  );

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

  const handleRequestPermission = (kind: "notifications" | "overlay" | "battery" | "autostart") => {
    void invoke("request_mobile_permission", { kind })
      .then(() => {
        window.setTimeout(refreshMobilePerms, 450);
      })
      .catch(() => {});
  };

  const handleBackgroundMouseDown = (e: MouseEvent<HTMLDivElement>) => {
    if (!capabilities.supportsWindowControls || e.button !== 0) return;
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

  const showOnboarding = Boolean(
    capabilities.loaded && capabilities.isMobile && snapshot?.config.onboardingCompleted === false,
  );
  const allRequiredMobilePermsReady = Boolean(
    mobilePerms &&
      mobilePerms.notificationsGranted &&
      mobilePerms.batteryOptimizationIgnored &&
      (!capabilities.supportsSystemOverlay || mobilePerms.overlayGranted),
  );

  useEffect(() => {
    if (!showOnboarding || allRequiredMobilePermsReady) return;
    const timer = window.setInterval(refreshMobilePerms, 1200);
    return () => window.clearInterval(timer);
  }, [showOnboarding, allRequiredMobilePermsReady, refreshMobilePerms]);

  if (!snapshot || !capabilities.loaded) {
    return (
      <div className="flex h-full items-center justify-center bg-[var(--win-bg)] text-xs text-[var(--text-tertiary)]">
        LullRest
      </div>
    );
  }

  if (showOnboarding) {
    return (
      <OnboardingView
        capabilities={capabilities}
        mobilePerms={mobilePerms}
        lang={lang}
        isDark={isDark}
        t={t}
        onPatchConfig={patchConfig}
        onRequestPermission={handleRequestPermission}
        onComplete={() => {
          void invoke("complete_mobile_onboarding").catch(() => {});
        }}
      />
    );
  }

  const presented = presentAppState(snapshot, t);
  const missingOverlayPerm = Boolean(
    capabilities.supportsSystemOverlay &&
      snapshot.config.mobileOverlayEnabled !== false &&
      mobilePerms &&
      !mobilePerms.overlayGranted,
  );
  const needsPermAttention = Boolean(
    capabilities.isMobile &&
      mobilePerms &&
      (!mobilePerms.notificationsGranted ||
        !mobilePerms.batteryOptimizationIgnored ||
        missingOverlayPerm),
  );

  const nextMissingPermission = (): "notifications" | "overlay" | "battery" => {
    if (mobilePerms && !mobilePerms.notificationsGranted) return "notifications";
    if (mobilePerms && !mobilePerms.batteryOptimizationIgnored) return "battery";
    return "overlay";
  };

  const missingPermissionMessage = (): string => {
    if (mobilePerms && !mobilePerms.notificationsGranted) return t.permBannerNotif;
    if (mobilePerms && !mobilePerms.batteryOptimizationIgnored) return t.permBannerBattery;
    if (missingOverlayPerm) return t.permBannerOverlay;
    return t.permBannerTitle;
  };

  const statusPill = (
    <span className="lull-card inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-[3px] text-[12px] font-medium text-[var(--text-secondary)] md:px-2 md:py-[2px] md:text-[11px]">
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

  const navTabs = (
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
        dot={hasPendingUpdate(updateStatus) && page !== "about"}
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
  );

  return (
    <div
      onMouseDown={handleBackgroundMouseDown}
      className={`relative flex h-full flex-col overflow-hidden bg-[var(--win-bg)] text-[var(--text-primary)] ${
        capabilities.supportsWindowControls && !isMac ? "border border-[var(--card-border)]" : ""
      }`}
      style={{
        paddingTop: capabilities.isMobile ? "var(--safe-top)" : undefined,
      }}
    >
      {/* Subtle Ambient Breathing Aura */}
      {(page === "home" || page === "about") && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
          <div
            className="lull-aura-blob"
            style={{
              left: page === "about" ? "50%" : undefined,
              background: `radial-gradient(circle, ${presented.auraColor} 0%, transparent 68%)`,
              animationPlayState: presented.isFrozen ? "paused" : "running",
            }}
          />
        </div>
      )}

      {/* Responsive Header: Compact on <680px, Centered 3-Tab on >=680px */}
      <header
        className={`relative z-10 flex h-[56px] shrink-0 items-center justify-between px-4 md:grid md:h-[52px] md:grid-cols-[1fr_auto_1fr] md:pt-0.5 ${
          isMac ? "md:pl-[82px] md:pr-5" : "md:px-5"
        }`}
      >
        {/* Left: Breathing Emblem + Name (+ Authoritative Status Pill) */}
        <div className="flex items-center gap-2.5 md:gap-2">
          <div className="lull-card flex h-[30px] w-[30px] items-center justify-center rounded-[9px] md:h-[26px] md:w-[26px] md:rounded-[8px]">
            <BrandMark className="h-[17px] w-[17px] md:h-[15px] md:w-[15px]" />
          </div>
          <span className="shrink-0 whitespace-nowrap text-[15.5px] font-semibold tracking-tight md:text-[13.5px]">
            {t.appName}
          </span>
          {(!isMac || capabilities.isMobile) && statusPill}
        </div>

        {/* Center (>=680px): Clean Floating Capsule Tabs */}
        <div className="hidden md:flex md:justify-center">{navTabs}</div>

        {/* Right: Quick Theme + Window Controls (or Status Pill on macOS) */}
        <div className="flex items-center justify-end gap-0.5">
          {isMac && !capabilities.isMobile && (
            <div className="mr-1.5 flex items-center">{statusPill}</div>
          )}
          <button
            type="button"
            onClick={() => patchConfig({ theme: isDark ? "light" : "dark" })}
            title={t.labelTheme}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] transition hover:bg-[var(--btn-ghost-hover)] hover:text-[var(--text-primary)] md:h-7 md:w-7"
          >
            {isDark ? (
              <Sun size={16} strokeWidth={1.85} className="md:h-3.5 md:w-3.5" />
            ) : (
              <Moon size={16} strokeWidth={1.85} className="md:h-3.5 md:w-3.5" />
            )}
          </button>
          {capabilities.supportsWindowControls && !isMac && (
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

      {/* Mobile on-demand background safeguard strip (auto-hides once ready) */}
      {needsPermAttention && page !== "settings" && (
        <div className="relative z-10 mx-auto w-full max-w-[780px] px-4 pb-1.5 md:px-7">
          <div className="lull-card flex items-center justify-between gap-2.5 rounded-[12px] px-3.5 py-2 text-[13px] md:text-[12px]">
            <span className="flex min-w-0 items-center gap-2 text-[var(--text-secondary)]">
              <ShieldAlert size={15} className="shrink-0 text-amber-500" />
              <span className="truncate">{missingPermissionMessage()}</span>
            </span>
            <button
              type="button"
              onClick={() => handleRequestPermission(nextMissingPermission())}
              className="lull-btn-primary shrink-0 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium md:px-3 md:py-1 md:text-[11.5px]"
            >
              {t.permBannerFix}
            </button>
          </div>
        </div>
      )}

      {/* One-time "updated to vX" notice after an upgrade */}
      {updateStatus?.justUpdatedFrom && (
        <div className="relative z-10 mx-auto w-full max-w-[780px] px-4 pb-1.5 md:px-7">
          <div className="lull-card flex items-center justify-between gap-2.5 rounded-[12px] px-3.5 py-2 text-[13px] md:text-[12px]">
            <span className="flex min-w-0 items-center gap-2 text-[var(--text-secondary)]">
              <Sparkles size={15} className="shrink-0 text-emerald-500" />
              <span className="truncate">{t.updatedNotice(updateStatus.currentVersion)}</span>
            </span>
            <span className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() =>
                  void invoke("open_external_url", {
                    url: `https://github.com/YangMingSJTU/LullRest/releases/tag/v${updateStatus.currentVersion}`,
                  }).catch(() => {})
                }
                className="rounded-full px-2.5 py-1 text-[12.5px] font-medium text-[var(--text-primary)] transition hover:bg-[var(--btn-ghost-hover)] md:text-[11.5px]"
              >
                {t.updatedNoticeView}
              </button>
              <button
                type="button"
                onClick={() => void invoke("dismiss_update_notice").catch(() => {})}
                className="flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-tertiary)] transition hover:bg-[var(--btn-ghost-hover)] hover:text-[var(--text-primary)]"
              >
                <X size={13} strokeWidth={1.85} />
              </button>
            </span>
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="relative z-10 flex min-h-0 flex-1 flex-col">
        {page === "home" ? (
          <FocusView snapshot={snapshot} presented={presented} t={t} />
        ) : page === "settings" ? (
          <SettingsView
            snapshot={snapshot}
            capabilities={capabilities}
            mobilePerms={mobilePerms}
            t={t}
            isMac={isMac}
            autostart={autostart}
            onToggleAutostart={handleToggleAutostart}
            onRequestPermission={handleRequestPermission}
            onPatchConfig={patchConfig}
          />
        ) : page === "debug" && debug.enabled ? (
          <DebugView
            snapshot={snapshot}
            debug={debug}
            capabilities={capabilities}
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
            update={updateStatus}
            isResting={
              snapshot?.phase.type === "preview" ||
              snapshot?.phase.type === "resting" ||
              snapshot?.phase.type === "dismissing"
            }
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

      {/* Narrow Screen (<680px): Floating Bottom Capsule Navigation Bar */}
      <div
        className="relative z-20 flex shrink-0 justify-center px-4 pt-1 md:hidden"
        style={{
          paddingBottom: "calc(var(--safe-bottom) + 12px)",
        }}
      >
        {navTabs}
      </div>

      {/* Single-WebView Embedded Foreground Stages (Mobile) */}
      {!capabilities.supportsMultiWindow && (
        <>
          <CapsuleBar snapshot={snapshot} embedded />
          <OverlayStage snapshot={snapshot} shouldPlayChime embedded />
        </>
      )}
    </div>
  );
}
