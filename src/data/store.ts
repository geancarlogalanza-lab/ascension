import { computed, signal } from "@preact/signals";
import { emptySources } from "@/domain/defaults.ts";
import { Derived, settle } from "@/domain/derive.ts";
import { compare, type Outcome } from "@/domain/outcome.ts";
import { dayIn, HOME_ZONE } from "@/domain/time.ts";
import type { Day, Sources } from "@/domain/types.ts";
import { readProfile, readSettings } from "@/domain/validate.ts";
import { nowInstant, nowMs } from "./clock.ts";
import { Database, difference, type Stored } from "./db.ts";

/*
  The one place that holds state. Every change goes through commit(), which works out the result,
  writes it to disk in a single transaction, and only then shows it. If the write fails, nothing on
  screen has changed and the caller is told.
*/

export type Phase = "opening" | "new" | "ready" | "failed";

const start = nowInstant();

export const phase = signal<Phase>("opening");
export const today = signal<Day>(dayIn(start, HOME_ZONE));
export const sources = signal<Sources>(emptySources(today.peek(), start));
/** Changes that may deserve a reward, oldest first, each with the state it led to. The reward layer empties it. */
export const news = signal<{ outcome: Outcome; after: Derived }[]>([]);

export const derived = computed(() => new Derived(sources.value, today.value));
/* Parts of it. Each keeps its identity while its own inputs stay the same, so a screen only
   renders again when something it shows has changed. */
export const settings = computed(() => sources.value.settings);
export const profile = computed(() => sources.value.profile);
export const exercises = computed(() => sources.value.exercises);
export const training = computed(() => derived.value.training);
export const inactivity = computed(() => derived.value.inactivity);
export const streaks = computed(() => derived.value.streaks);
export const progress = computed(() => derived.value.progress);
export const rank = computed(() => derived.value.rank);
export const achievements = computed(() => derived.value.achievements);

let database: Database;
let channel: BroadcastChannel | null = null;
let queue: Promise<unknown> = Promise.resolve();

export function refreshToday(): void {
  today.value = dayIn(nowMs(), sources.peek().settings.timeZone);
}

function take(stored: Stored | null): void {
  const now = nowInstant();
  if (!stored) {
    const day = dayIn(now, HOME_ZONE);
    today.value = day;
    sources.value = emptySources(day, now);
    phase.value = "new";
    return;
  }
  sources.value = { ...stored, profile: readProfile(stored.profile, now), settings: readSettings(stored.settings, dayIn(now, HOME_ZONE), now) };
  refreshToday();
  phase.value = "ready";
}

export async function openStore(name: string): Promise<void> {
  database = new Database(name);
  try {
    take(await database.read());
  } catch (error) {
    console.error(error);
    phase.value = "failed";
    return;
  }
  if (typeof BroadcastChannel !== "undefined") {
    channel = new BroadcastChannel(name);
    channel.onmessage = () => void reload();
  }
  // An update can add achievements that old workouts already earned.
  if (phase.peek() === "ready") await commit((current) => current, { quiet: true });
}

export function closeStore(): void {
  channel?.close();
  channel = null;
  database?.close();
}

/** Another tab saved something. */
const reload = (): Promise<unknown> => (queue = queue.then(async () => take(await database.read())).catch(console.error));

/** Runs one change at a time, in the order they were asked for. */
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const result = queue.then(work, work);
  queue = result.catch(() => {});
  return result;
}

export type Edit = (current: Sources) => Sources;

export function commit(edit: Edit, options: { quiet?: boolean } = {}): Promise<Outcome> {
  return inTurn(async () => {
    refreshToday();
    const before = sources.peek();
    const after = settle(edit(before), nowInstant()).sources;
    const changes = difference(before, after);
    const result = new Derived(after, today.peek());
    const outcome = compare(new Derived(before, today.peek()), result);
    if (changes.length) {
      await database.write(changes);
      sources.value = after;
      refreshToday();
      channel?.postMessage("changed");
      if (!options.quiet) news.value = [...news.peek(), { outcome, after: result }];
    }
    return outcome;
  });
}

/** What a change would do, without doing it. */
export function preview(edit: Edit): Outcome & { after: Derived } {
  const before = sources.peek();
  const after = new Derived(settle(edit(before), nowInstant()).sources, today.peek());
  return { ...compare(new Derived(before, today.peek()), after), after };
}

/** Swaps every record at once: the first start, a restored backup, or (with null) a full reset. */
export function replaceAll(next: Sources | null): Promise<void> {
  return inTurn(async () => {
    const settled = next && settle(next, nowInstant()).sources;
    await database.replace(settled && difference(null, settled));
    if (settled) {
      sources.value = settled;
      refreshToday();
      phase.value = "ready";
    } else take(null);
    channel?.postMessage("changed");
  });
}
