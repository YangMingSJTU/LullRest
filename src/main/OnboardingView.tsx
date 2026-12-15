import { useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BatteryCharging,
  Bell,
  CheckCircle2,
  Eye,
  Layers,
  Lock,
  Moon,
  PersonStanding,
  Sparkles,
  Sun,
} from "lucide-react";

import { getOemKeepAliveInfo, Messages, ResolvedLang } from "../shared/i18n";
import { AppConfig, MobilePermissions, PlatformCapabilities } from "../shared/types";

type PermissionKind = "notifications" | "overlay" | "battery" | "autostart";

interface OnboardingPermissionItem {
  kind: PermissionKind;
  title: string;
  desc: string;
  granted: boolean;
  icon: React.ReactNode;
}

export function OnboardingView({
  capabilities,
  mobilePerms,
  lang,
  isDark,
  t,
  onPatchConfig,
  onRequestPermission,
  onComplete,
}: {
  capabilities: PlatformCapabilities;
  mobilePerms: MobilePermissions | null;
  lang: ResolvedLang;
  isDark: boolean;
  t: Messages;
  onPatchConfig: (patch: Partial<AppConfig>) => void;
  onRequestPermission: (kind: PermissionKind) => void;
  onComplete: () => void;
}) {
  const [step, setStep] = useState<1 | 2>(1);

  const items: OnboardingPermissionItem[] = [
    {
      kind: "notifications",
      title: t.onbPermNotifTitle,
      desc: t.onbPermNotifDesc,
      granted: Boolean(mobilePerms?.notificationsGranted),
      icon: <Bell size={17} strokeWidth={1.85} />,
    },
    {
      kind: "battery",
      title: t.onbPermBatteryTitle,
      desc: t.onbPermBatteryDesc,
      granted: Boolean(mobilePerms?.batteryOptimizationIgnored),
      icon: <BatteryCharging size={17} strokeWidth={1.85} />,
    },
  ];

  if (capabilities.supportsSystemOverlay) {
    items.push({
      kind: "overlay",
      title: t.onbPermOverlayTitle,
      desc: t.onbPermOverlayDesc,
      granted: Boolean(mobilePerms?.overlayGranted),
      icon: <Layers size={17} strokeWidth={1.85} />,
    });
  }

  const totalCount = items.length;
  const readyCount = items.filter((item) => item.granted).length;
  const remainingCount = totalCount - readyCount;
  const allReady = mobilePerms !== null && remainingCount === 0;
  const oemInfo = getOemKeepAliveInfo(mobilePerms?.manufacturer, lang);

  return (
    <div
      className="relative flex h-full flex-col overflow-hidden bg-[var(--win-bg)] text-[var(--text-primary)]"
      style={{
        paddingTop: "var(--safe-top)",
        paddingBottom: "var(--safe-bottom)",
      }}
    >
      {/* Subtle Ambient Aura aligned with desktop tokens.css */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div
          className="lull-aura-blob"
          style={{
            left: "50%",
            top: "26%",
            background: "radial-gradient(circle, var(--aura-active) 0%, transparent 68%)",
          }}
        />
      </div>

      {/* Top Bar: Emblem + Step Pill + Language & Theme Controls */}
      <header className="relative z-10 flex h-[56px] shrink-0 items-center justify-between px-4 md:px-8">
        <div className="flex items-center gap-2.5">
          <div className="lull-card flex h-[30px] w-[30px] items-center justify-center rounded-[9px]">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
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
          <span className="text-[15.5px] font-semibold tracking-tight">{t.appName}</span>
          <span className="lull-card rounded-full px-2.5 py-[2px] font-mono text-[11.5px] font-medium text-[var(--text-secondary)]">
            {t.onbStepLabel(step, 2)}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onPatchConfig({ language: lang === "zh" ? "en" : "zh" })}
            className="lull-card flex h-8 items-center justify-center rounded-lg px-3 text-[12px] font-medium text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
          >
            {lang === "zh" ? "EN" : "中文"}
          </button>
          <button
            type="button"
            onClick={() => onPatchConfig({ theme: isDark ? "light" : "dark" })}
            title={t.labelTheme}
            className="lull-card flex h-8 w-8 items-center justify-center rounded-lg text-[var(--text-secondary)] transition hover:text-[var(--text-primary)]"
          >
            {isDark ? <Sun size={15} strokeWidth={1.85} /> : <Moon size={15} strokeWidth={1.85} />}
          </button>
        </div>
      </header>

      {/* Scrollable Body */}
      <main className="relative z-10 min-h-0 flex-1 overflow-y-auto px-4 py-2 md:px-8">
        <div className="mx-auto flex min-h-full w-full max-w-[540px] flex-col justify-center">
          {step === 1 ? (
            <div className="space-y-5 py-1">
              {/* Calm Hero Emblem */}
              <div className="flex flex-col items-center text-center">
                <div className="relative mb-4 flex h-[74px] w-[74px] items-center justify-center">
                  <div className="lull-halo-outer" />
                  <div className="lull-card flex h-full w-full items-center justify-center rounded-full">
                    <svg width="32" height="32" viewBox="0 0 24 24" fill="none">
                      <circle
                        cx="12"
                        cy="12"
                        r="8.5"
                        stroke="currentColor"
                        strokeOpacity="0.24"
                        strokeWidth="1.6"
                      />
                      <path
                        d="M12 3.5A8.5 8.5 0 1 1 5.2 17.1"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                      />
                      <circle cx="12" cy="12" r="2.2" fill="currentColor" />
                    </svg>
                  </div>
                </div>
                <h1 className="text-[22px] font-semibold tracking-tight md:text-[24px]">
                  {t.onbWelcomeTitle}
                </h1>
                <p className="mt-2 max-w-[440px] text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
                  {t.onbWelcomeSubtitle}
                </p>
              </div>

              {/* Scientific Rhythm Cards (monochrome tokens + 6px status dot parity) */}
              <div className="space-y-2.5">
                <div className="lull-card flex items-center gap-3.5 rounded-[14px] px-4 py-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--btn-ghost-bg)] text-[var(--text-primary)]">
                    <Eye size={17} strokeWidth={1.85} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[14px] font-semibold">
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ background: "var(--blink-ring-active)" }}
                        />
                        <span>{t.aboutRhythmBlinkLabel}</span>
                      </span>
                      <span className="font-mono text-[12px] font-semibold text-[var(--text-secondary)]">
                        {t.aboutRhythmBlinkVal}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[12.5px] text-[var(--text-secondary)]">
                      {t.onbBlinkNote}
                    </p>
                  </div>
                </div>

                <div className="lull-card flex items-center gap-3.5 rounded-[14px] px-4 py-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--btn-ghost-bg)] text-[var(--text-primary)]">
                    <Sparkles size={17} strokeWidth={1.85} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[14px] font-semibold">
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ background: "var(--accent-active)" }}
                        />
                        <span>{t.aboutRhythmShortLabel}</span>
                      </span>
                      <span className="font-mono text-[12px] font-semibold text-[var(--text-secondary)]">
                        {t.aboutRhythmShortVal}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[12.5px] text-[var(--text-secondary)]">
                      {t.onbShortNote}
                    </p>
                  </div>
                </div>

                <div className="lull-card flex items-center gap-3.5 rounded-[14px] px-4 py-3">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--btn-ghost-bg)] text-[var(--text-primary)]">
                    <PersonStanding size={17} strokeWidth={1.85} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-[14px] font-semibold">
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ background: "var(--accent-long)" }}
                        />
                        <span>{t.aboutRhythmLongLabel}</span>
                      </span>
                      <span className="font-mono text-[12px] font-semibold text-[var(--text-secondary)]">
                        {t.aboutRhythmLongVal}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[12.5px] text-[var(--text-secondary)]">
                      {t.onbLongNote}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5 py-0.5">
              <div>
                <div className="flex items-center justify-between gap-2.5">
                  <h1 className="text-[19px] font-semibold tracking-tight md:text-[22px]">
                    {t.onbPermsTitle}
                  </h1>
                  <span
                    className={`lull-card shrink-0 rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                      allReady ? "text-[var(--text-primary)]" : "text-[var(--text-secondary)]"
                    }`}
                  >
                    {t.onbReadyProgress(readyCount, totalCount)}
                  </span>
                </div>
                <p className="mt-1 text-[12px] leading-snug text-[var(--text-secondary)]">
                  {t.onbPermsSubtitle}
                </p>

                {/* Monochrome Segmented Progress Bar matching FocusView */}
                <div
                  className="mt-2.5 grid gap-1.5"
                  style={{ gridTemplateColumns: `repeat(${totalCount}, 1fr)` }}
                >
                  {items.map((item) => (
                    <div
                      key={item.kind}
                      className="h-[5px] rounded-full transition-colors duration-300"
                      style={{
                        background: item.granted ? "var(--ring-active)" : "var(--ring-track)",
                      }}
                    />
                  ))}
                </div>
              </div>

              {/* Hard-Required Permissions Checklist */}
              <div className="space-y-2">
                {items.map((item) => (
                  <div key={item.kind} className="lull-card rounded-[13px] px-3.5 py-2.5 transition">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[var(--btn-ghost-bg)] text-[var(--text-primary)]">
                          {item.icon}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[13.5px] font-semibold leading-snug">
                              {item.title}
                            </span>
                            <span className="rounded-md bg-[var(--btn-ghost-bg)] px-1.5 py-[1px] text-[10px] font-semibold text-[var(--text-secondary)]">
                              {t.onbRequiredTag}
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11.5px] leading-[1.4] text-[var(--text-secondary)]">
                            {item.desc}
                          </p>
                        </div>
                      </div>

                      {item.granted ? (
                        <span className="mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--btn-ghost-bg)] px-3 py-1.5 text-[12px] font-medium text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 size={13.5} />
                          <span>{t.permReady}</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onRequestPermission(item.kind)}
                          className="lull-btn-primary mt-0.5 shrink-0 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium"
                        >
                          {t.permGrant}
                        </button>
                      )}
                    </div>
                  </div>
                ))}

                {/* Brand-specific Recents Lock & Autostart hint (shown ONLY on Chinese OEMs, non-blocking) */}
                {oemInfo.isChineseOem && (
                  <div className="lull-card flex items-center justify-between gap-3 rounded-[13px] px-3.5 py-2.5">
                    <div className="flex min-w-0 items-start gap-2.5">
                      <Lock
                        size={14}
                        strokeWidth={1.85}
                        className="mt-0.5 shrink-0 text-[var(--text-secondary)]"
                      />
                      <p className="text-[11.5px] leading-snug text-[var(--text-secondary)]">
                        {oemInfo.tip}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onRequestPermission("autostart")}
                      className="lull-btn-secondary shrink-0 rounded-full px-3 py-1.5 text-[11.5px] font-medium"
                    >
                      {t.oemLockBtn}
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Pinned Bottom Action Footer */}
      <footer className="relative z-10 shrink-0 px-4 pb-3.5 pt-2 md:px-8">
        <div className="mx-auto w-full max-w-[540px]">
          {step === 1 ? (
            <button
              type="button"
              onClick={() => setStep(2)}
              className="lull-btn-primary flex h-[48px] w-full items-center justify-center gap-2 rounded-[14px] text-[15px] font-semibold"
            >
              <span>{t.onbNextBtn}</span>
              <ArrowRight size={16} strokeWidth={2} />
            </button>
          ) : (
            <div className="space-y-2">
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="lull-btn-secondary flex h-[48px] shrink-0 items-center justify-center gap-1.5 rounded-[14px] px-4 text-[14px] font-medium"
                >
                  <ArrowLeft size={15} strokeWidth={1.9} />
                  <span>{t.onbBackBtn}</span>
                </button>
                <button
                  type="button"
                  disabled={!allReady}
                  onClick={onComplete}
                  className={`lull-btn-primary flex h-[48px] flex-1 items-center justify-center rounded-[14px] text-[15px] font-semibold transition ${
                    !allReady ? "cursor-not-allowed opacity-45" : ""
                  }`}
                >
                  {t.onbStartBtn}
                </button>
              </div>
              <p
                className={`text-center text-[12px] ${
                  allReady
                    ? "font-medium text-emerald-600 dark:text-emerald-400"
                    : "text-[var(--text-tertiary)]"
                }`}
              >
                {allReady ? t.onbAllReadyHint : t.onbRemainingHint(Math.max(1, remainingCount))}
              </p>
            </div>
          )}
        </div>
      </footer>
    </div>
  );
}
