import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";

import { useAppSnapshot } from "../shared/hooks";
import { OverlayStage } from "../shared/OverlayStage";

export function OverlayApp() {
  const [snapshot] = useAppSnapshot();
  const isPrimaryOverlay = getCurrentWebviewWindow().label === "overlay-0";

  return <OverlayStage snapshot={snapshot} shouldPlayChime={isPrimaryOverlay} />;
}
