import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

import { DebugSnapshot, EMPTY_DEBUG_SNAPSHOT, EVENT_DEBUG_CHANGED } from "./types";

export function useDebugSnapshot() {
  const [debug, setDebug] = useState<DebugSnapshot>(EMPTY_DEBUG_SNAPSHOT);

  useEffect(() => {
    let active = true;

    invoke<DebugSnapshot>("get_debug_snapshot")
      .then((snap) => {
        if (active) setDebug(snap);
      })
      .catch(() => {});

    const unlistenPromise = listen<DebugSnapshot>(EVENT_DEBUG_CHANGED, (event) => {
      if (active) setDebug(event.payload);
    });

    return () => {
      active = false;
      void unlistenPromise.then((fn) => fn());
    };
  }, []);

  const setDebugMode = useCallback(async (enabled: boolean): Promise<DebugSnapshot | null> => {
    try {
      const snap = await invoke<DebugSnapshot>("set_debug_mode", { enabled });
      setDebug(snap);
      return snap;
    } catch {
      return null;
    }
  }, []);

  return { debug, setDebug, setDebugMode };
}
