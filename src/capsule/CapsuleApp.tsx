import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

import { getMessages, resolveLanguage } from "../shared/i18n";
import { AppSnapshot, EVENT_STATE_CHANGED } from "../shared/types";

export function CapsuleApp() {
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

  const lang = useMemo(
    () => resolveLanguage(snapshot?.config.language ?? "system"),
    [snapshot?.config.language],
  );
  const t = useMemo(() => getMessages(lang), [lang]);

  if (!snapshot || snapshot.phase.type !== "preview") {
    return null;
  }

  const { kind, remainingSec } = snapshot.phase;
  const isLong = kind === "long";

  return (
    <div className="capsule-shell">
      <div className="capsule-pill">
        <span className={`capsule-dot ${isLong ? "is-long" : ""}`} />
        <span className="capsule-text">
          {isLong ? t.capsuleLongLabel(remainingSec) : t.capsuleShortLabel(remainingSec)}
        </span>
        <div className="capsule-actions">
          <button
            type="button"
            className="capsule-btn"
            onClick={() => void invoke("snooze_break")}
          >
            {t.capsuleSnooze(snapshot.config.snoozeDurationMin)}
          </button>
          <button
            type="button"
            className="capsule-btn capsule-btn-primary"
            onClick={() => void invoke("trigger_rest_now", { kind })}
          >
            {t.capsuleRestNow}
          </button>
        </div>
      </div>
    </div>
  );
}
