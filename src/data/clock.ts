import { nextMidnight } from "@/domain/time.ts";
import type { Instant } from "@/domain/types.ts";

/** Only tests and the development build move this. */
let shift = 0;

export const nowMs = (): number => Date.now() + shift;
export const nowInstant = (): Instant => new Date(nowMs()).toISOString();
export const setClock = (ms: number | null): void => {
  shift = ms === null ? 0 : ms - Date.now();
};

/**
 * Calls back when the date changes. One timer runs until the next midnight, and the date is checked
 * again whenever the app comes back to the front, because phones stop timers while they sleep.
 */
export function watchDate(zone: () => string, check: () => void): () => void {
  let timer: ReturnType<typeof setTimeout>;
  const plan = () => {
    clearTimeout(timer);
    timer = setTimeout(wake, Math.min(nextMidnight(nowMs(), zone()) - nowMs() + 30, 2 ** 31 - 1));
  };
  const wake = () => {
    check();
    plan();
  };
  const visible = () => {
    if (document.visibilityState === "visible") wake();
  };
  plan();
  document.addEventListener("visibilitychange", visible);
  addEventListener("pageshow", wake);
  addEventListener("focus", wake);
  return () => {
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", visible);
    removeEventListener("pageshow", wake);
    removeEventListener("focus", wake);
  };
}
