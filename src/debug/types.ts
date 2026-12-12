import { GlobalStatus } from "../shared/types";

export const EVENT_DEBUG_CHANGED = "lullrest://debug";

export interface DebugSensors {
  idleSec: number;
  fullscreenNow: boolean;
  screenLocked: boolean;
  foregroundClass: string;
  foregroundTitle: string;
}

export interface TransitionLogEntry {
  time: string;
  from: GlobalStatus;
  to: GlobalStatus;
  reason: string;
}

export interface DebugSnapshot {
  enabled: boolean;
  sensors: DebugSensors;
  logs: TransitionLogEntry[];
  debugHotkeyHint: string;
}

export const EMPTY_DEBUG_SNAPSHOT: DebugSnapshot = {
  enabled: false,
  sensors: {
    idleSec: 0,
    fullscreenNow: false,
    screenLocked: false,
    foregroundClass: "",
    foregroundTitle: "",
  },
  logs: [],
  debugHotkeyHint: "Ctrl+Alt+Shift+1/2/3/4",
};
