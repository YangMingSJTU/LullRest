import { Dispatch, SetStateAction, useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

import {
  AppSnapshot,
  EVENT_STATE_CHANGED,
  EVENT_UPDATE_STATUS,
  PlatformCapabilities,
  UpdateStatus,
} from "./types";

const DEFAULT_DESKTOP_CAPABILITIES: PlatformCapabilities = {
  platform: "windows",
  isMobile: false,
  supportsWindowControls: true,
  supportsMultiWindow: true,
  supportsGlobalShortcuts: true,
  supportsAutostart: true,
  supportsFullscreenDnd: true,
  supportsSystemDnd: false,
  supportsSystemOverlay: true,
  supportsLiveCapsule: false,
};

/**
 * Subscribes to the backend in-app update manager (check / download progress / ready state).
 */
export function useUpdateStatus(): [
  UpdateStatus | null,
  Dispatch<SetStateAction<UpdateStatus | null>>,
] {
  const [status, setStatus] = useState<UpdateStatus | null>(null);

  useEffect(() => {
    let active = true;
    invoke<UpdateStatus>("get_update_status")
      .then((s) => {
        if (active) setStatus(s);
      })
      .catch(() => {});

    const unlistenPromise = listen<UpdateStatus>(EVENT_UPDATE_STATUS, (event) => {
      if (active) setStatus(event.payload);
    });

    return () => {
      active = false;
      void unlistenPromise.then((fn) => fn());
    };
  }, []);

  return [status, setStatus];
}

/**
 * Subscribes a WebView window to the authoritative backend snapshot stream.
 */
export function useAppSnapshot(): [
  AppSnapshot | null,
  Dispatch<SetStateAction<AppSnapshot | null>>,
] {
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

    return () => {
      active = false;
      void unlistenPromise.then((fn) => fn());
    };
  }, []);

  return [snapshot, setSnapshot];
}

/**
 * Queries authoritative runtime platform capabilities once on mount.
 */
export function usePlatformCapabilities(): PlatformCapabilities & { loaded: boolean } {
  const [caps, setCaps] = useState<PlatformCapabilities & { loaded: boolean }>({
    ...DEFAULT_DESKTOP_CAPABILITIES,
    loaded: false,
  });

  useEffect(() => {
    let active = true;
    invoke<PlatformCapabilities>("get_platform_capabilities")
      .then((res) => {
        if (active && res) setCaps({ ...res, loaded: true });
      })
      .catch(() => {
        if (active) setCaps((prev) => ({ ...prev, loaded: true }));
      });
    return () => {
      active = false;
    };
  }, []);

  return caps;
}

/**
 * Synchronizes `document.documentElement.classList("dark")` with the user's theme preference
 * and OS color-scheme changes, returning whether dark mode is currently active.
 */
export function useSyncTheme(themePref: string = "system"): boolean {
  const [isDark, setIsDark] = useState<boolean>(() => {
    if (themePref === "dark") return true;
    if (themePref === "light") return false;
    return typeof window !== "undefined"
      ? window.matchMedia("(prefers-color-scheme: dark)").matches
      : false;
  });

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      const dark = themePref === "dark" || (themePref === "system" && media.matches);
      setIsDark(dark);
      document.documentElement.classList.toggle("dark", dark);
    };

    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [themePref]);

  return isDark;
}

/**
 * Unified 1.5s hold-to-confirm gesture hook supporting pointer press and external keyboard hold.
 */
export function useHoldAction({
  durationMs = 1500,
  enabled = true,
  externalHeld = false,
  onComplete,
}: {
  durationMs?: number;
  enabled?: boolean;
  externalHeld?: boolean;
  onComplete: () => void;
}) {
  const [pointerHeld, setPointerHeld] = useState(false);
  const [progress, setProgress] = useState(0);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const isHolding = enabled && (pointerHeld || externalHeld);

  const cancelHold = useCallback(() => {
    setPointerHeld(false);
  }, []);

  useEffect(() => {
    if (!enabled) {
      setPointerHeld(false);
      setProgress(0);
    }
  }, [enabled]);

  useEffect(() => {
    if (!isHolding) {
      setProgress(0);
      return;
    }

    if (durationMs <= 0) {
      onCompleteRef.current();
      setPointerHeld(false);
      return;
    }

    let rafId = 0;
    let completed = false;
    const start = performance.now();

    const step = (now: number) => {
      const frac = Math.min(1, (now - start) / durationMs);
      setProgress(frac);
      if (frac >= 1 && !completed) {
        completed = true;
        setPointerHeld(false);
        setProgress(0);
        onCompleteRef.current();
        return;
      }
      rafId = window.requestAnimationFrame(step);
    };

    rafId = window.requestAnimationFrame(step);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [isHolding, durationMs]);

  return {
    isHolding,
    progress,
    cancelHold,
    bindPointer: {
      onPointerDown: (e: React.PointerEvent) => {
        if (!enabled || e.button > 0) return;
        setPointerHeld(true);
      },
      onPointerUp: () => setPointerHeld(false),
      onPointerLeave: () => setPointerHeld(false),
      onPointerCancel: () => setPointerHeld(false),
    },
  };
}
