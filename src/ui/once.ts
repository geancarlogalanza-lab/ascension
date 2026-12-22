import { useRef, useState } from "preact/hooks";
import { failed } from "./toast.tsx";

/**
 * Runs a save once. A second tap does nothing while the first is at work, and nothing after it went
 * well either, because the sheet is on its way out by then. Only a failed save can be tried again.
 */
export function useOnce(): { busy: boolean; once: (work: () => Promise<unknown>) => void } {
  const locked = useRef(false);
  const [busy, setBusy] = useState(false);
  const once = (work: () => Promise<unknown>) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    work().catch((error: unknown) => {
      failed(error);
      locked.current = false;
      setBusy(false);
    });
  };
  return { busy, once };
}
