import { signal } from "@preact/signals";

/*
  How the rest of the app speaks to the avatar. This file is small on purpose: whoever has news can
  import it without loading the engine that draws anything.
*/

export type Happening = "workout" | "xp" | "achievement" | "milestone" | "challenge";

/** What just happened, oldest first. The stage empties it. */
export const happened = signal<{ what: Happening; at: number }[]>([]);
export const tell = (what: Happening): void => {
  happened.value = [...happened.peek().slice(-3), { what, at: performance.now() }];
};
