import { useAppSnapshot } from "../shared/hooks";
import { CapsuleBar } from "../shared/CapsuleBar";

export function CapsuleApp() {
  const [snapshot] = useAppSnapshot();
  return <CapsuleBar snapshot={snapshot} />;
}
