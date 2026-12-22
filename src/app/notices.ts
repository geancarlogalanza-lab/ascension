import { effect } from "@preact/signals";
import { inactivity, phase, today } from "@/data/store.ts";
import { lapseRange } from "@/domain/vigil.ts";
import { count } from "@/domain/words.ts";
import { toast } from "@/ui/toast.tsx";
import { keep, kept } from "./keep.ts";
import { planRecovery, showLapses } from "./open.ts";

type Seen = { penalties: string[]; warnedOn: string };

function read(): Seen | null {
  const seen = kept("notices") as Partial<Seen> | null;
  return seen && Array.isArray(seen.penalties) ? { penalties: seen.penalties, warnedOn: String(seen.warnedOn ?? "") } : null;
}

/**
 * Says it once when the penalty is close, and once when one started while the app was closed. The
 * dashboard shows the same at any time, so a missed message loses nothing.
 */
export function watchInactivity(): void {
  effect(() => {
    if (phase.value !== "ready") return;
    const { lapses, now } = inactivity.value;
    const day = today.value;
    const seen = read();
    const fresh = seen ? lapses.filter((lapse) => !seen.penalties.includes(lapse.key)) : [];
    const newest = fresh[fresh.length - 1];
    if (newest) {
      toast(`An inactivity penalty started, for ${lapseRange(newest, day)}.`, { seconds: 10, action: { label: "Why?", run: () => void showLapses() } });
    } else if (now.state === "warning" && seen?.warnedOn !== day) {
      toast(`${count(now.counted.length, "day", "days")} without a workout. The penalty starts at midnight.`, { seconds: 10, action: { label: "Rest instead", run: () => void planRecovery(now.counted[0], day) } });
    }
    keep("notices", { penalties: lapses.map((lapse) => lapse.key), warnedOn: now.state === "warning" ? day : (seen?.warnedOn ?? "") } satisfies Seen);
  });
}
