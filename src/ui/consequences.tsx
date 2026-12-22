import { deleteWorkout, deletingWorkout, restoreWorkout } from "@/data/actions.ts";
import { preview, sources } from "@/data/store.ts";
import type { Outcome } from "@/domain/outcome.ts";
import type { Id } from "@/domain/types.ts";
import { count, integer, workoutName } from "@/domain/words.ts";
import { confirm } from "./sheet.tsx";
import { failed, toast } from "./toast.tsx";

/** What a change does to the numbers, in plain sentences. Nothing changes without saying so. */
export function consequences(outcome: Outcome): string[] {
  const { net, level, records, penalties } = outcome;
  const lines: string[] = [];
  if (net < 0) lines.push(`Your total goes down by ${integer(-net)} XP.`);
  if (net > 0) lines.push(`Your total goes up by ${integer(net)} XP.`);
  if (level.to !== level.from) lines.push(`Your level goes from ${level.from} to ${level.to}.`);
  if (records.lost > 0) lines.push(`${count(records.lost, "personal record", "personal records")} will no longer count.`);
  if (penalties.added > 0) lines.push("It leaves a gap that is long enough for an inactivity penalty.");
  if (penalties.removed > 0) lines.push(`${count(penalties.removed, "inactivity penalty is", "inactivity penalties are")} taken back.`);
  return lines;
}

/** Asks, deletes, and leaves a way back. Resolves to true when it is gone. */
export async function removeWorkout(id: Id): Promise<boolean> {
  const workout = sources.value.workouts.find((one) => one.id === id);
  if (!workout) return false;
  const lines = consequences(preview(deletingWorkout(id)));
  const sure = await confirm({
    title: "Delete this workout?",
    body: (
      <>
        <p>{workoutName(workout)} and everything in it will be removed.</p>
        {lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
        <p>Achievements you already unlocked stay yours.</p>
      </>
    ),
    confirm: "Delete workout",
    cancel: "Keep it",
    harm: true,
  });
  if (!sure) return false;
  const { exercises } = sources.value;
  try {
    await deleteWorkout(id);
  } catch (error) {
    failed(error);
    return false;
  }
  toast("Workout deleted.", { action: { label: "Undo", run: () => void restoreWorkout(workout, exercises).catch(failed) } });
  return true;
}
