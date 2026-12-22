import { signal } from "@preact/signals";
import { derived } from "@/data/store.ts";
import { rehearsal, type Show } from "./show.ts";

/** What is waiting to be shown, one after the other. */
export const waiting = signal<{ id: number; show: Show }[]>([]);
let serial = 0;

export const give = (show: Show): void => {
  waiting.value = [...waiting.peek(), { id: ++serial, show }];
};

/** Plays the next level-up without giving it. */
export const rehearse = (): void => give(rehearsal(derived.peek()));
