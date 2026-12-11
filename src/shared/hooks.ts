import { Dispatch, SetStateAction, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

import { AppSnapshot, EVENT_STATE_CHANGED } from "./types";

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
