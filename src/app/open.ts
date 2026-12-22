import type { Day, Id } from "@/domain/types.ts";
import { toast } from "@/ui/toast.tsx";

/*
  Everything that opens on top of a page, loaded the first time it is needed. Pages only know these
  names, so none of them has to carry the others.
*/

const missing = (error: unknown) => {
  console.error(error);
  toast("That part of the app did not load. Check your connection and reload.", { tone: "harm", action: { label: "Reload", run: () => location.reload() } });
};

const editor = () => import("@/views/log/Editor.tsx");
const details = () => import("@/views/log/Details.tsx");
const recovery = () => import("@/views/log/Recovery.tsx");
const lapses = () => import("@/views/inactivity/Lapses.tsx");
const relic = () => import("@/views/achievements/RelicSheet.tsx");
const player = () => import("@/views/profile/PlayerSheet.tsx");
const goal = () => import("@/views/goals/GoalSheet.tsx");

export const logWorkout = (day?: Day): Promise<void> => editor().then((part) => part.openEditor({ day }), missing);
export const editWorkout = (id: Id): Promise<void> => editor().then((part) => part.openEditor({ id }), missing);
/** A new workout with the exercises of an old one. */
export const repeatWorkout = (id: Id): Promise<void> => editor().then((part) => part.openEditor({ repeat: id }), missing);
export const showWorkout = (id: Id): Promise<void> => details().then((part) => part.openDetails(id), missing);
export const planRecovery = (from?: Day, to?: Day): Promise<void> => recovery().then((part) => part.openRecovery(from, to), missing);
export const showLapses = (): Promise<void> => lapses().then((part) => part.openLapses(), missing);
export const showRelic = (id: Id): Promise<void> => relic().then((part) => part.openRelic(id), missing);
export const showGoal = (list: "milestones" | "challenges", id: Id): Promise<void> => goal().then((part) => part.openGoal(list, id), missing);
export const editPlayer = (): Promise<void> => player().then((part) => part.openPlayer(), missing);

/** Fetched while nothing else is going on, so the first tap is as quick as the second. */
export const preloadSheets = (): Promise<unknown> => Promise.allSettled([editor(), details(), recovery(), lapses(), relic(), player(), goal()]);
