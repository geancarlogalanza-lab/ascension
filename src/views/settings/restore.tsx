import type { ComponentChildren } from "preact";
import { useRef, useState } from "preact/hooks";
import { combine } from "@/data/backup.ts";
import { nowInstant } from "@/data/clock.ts";
import { replaceAll, sources, today } from "@/data/store.ts";
import { dayIn, formatDate } from "@/domain/time.ts";
import type { Sources } from "@/domain/types.ts";
import { readBackup } from "@/domain/validate.ts";
import { count } from "@/domain/words.ts";
import { useOnce } from "@/ui/once.ts";
import { Choices } from "@/ui/parts.tsx";
import { openSheet, SheetFrame, useSheet } from "@/ui/sheet.tsx";
import { failed, toast } from "@/ui/toast.tsx";

const PROBLEMS = {
  "not-json": "That file cannot be read as a backup. Choose the .json file that Ascension saved.",
  "not-ours": "That file is not an Ascension backup. Choose the .json file that Ascension saved.",
  "too-new": "That backup comes from a newer version of Ascension. Reload the app to update it, then try again.",
};

/** Reads a chosen file and, if it is a backup, asks what to do with it. */
export async function openRestore(file: File): Promise<void> {
  let text: string;
  try {
    text = await file.text();
  } catch (error) {
    console.error(error);
    toast("The file could not be opened. Try choosing it again.", { tone: "harm", seconds: 8 });
    return;
  }
  const result = readBackup(text, today.peek(), nowInstant());
  if (!result.ok) {
    toast(PROBLEMS[result.reason], { tone: "harm", seconds: 10 });
    return;
  }
  openSheet(() => <Restore incoming={result.sources} skipped={result.skipped} />, { label: "Restore a backup" });
}

export function RestoreButton({ class: look, children }: { class: string; children: ComponentChildren }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          event.currentTarget.value = "";
          if (file) void openRestore(file);
        }}
      />
      <button type="button" class={look} onClick={() => input.current?.click()}>
        {children}
      </button>
    </>
  );
}

/** "94 workouts, 12 exercises and 3 milestones" */
export function contents({ workouts, exercises, recovery, achievements, milestones, challenges }: Sources): string {
  const parts = [
    count(workouts.length, "workout", "workouts"),
    exercises.length && count(exercises.length, "exercise", "exercises"),
    recovery.length && count(recovery.length, "recovery day", "recovery days"),
    milestones.length && count(milestones.length, "milestone", "milestones"),
    challenges.length && count(challenges.length, "challenge", "challenges"),
    achievements.length && `${count(achievements.length, "achievement", "achievements")} of your own`,
  ].filter((part) => typeof part === "string");
  return parts.length === 1 ? parts[0]! : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

const isEmpty = ({ workouts, recovery, milestones, challenges, achievements }: Sources) => !workouts.length && !recovery.length && !milestones.length && !challenges.length && !achievements.length;

function Restore({ incoming, skipped }: { incoming: Sources; skipped: number }) {
  const { close } = useSheet();
  const [before] = useState(() => sources.peek());
  const empty = isEmpty(before);
  const [how, setHow] = useState<"replace" | "add">(empty ? "replace" : "add");
  const { busy, once } = useOnce();
  const newest = incoming.workouts.reduce((day, workout) => (workout.day > day ? workout.day : day), "");

  const restore = () =>
    once(async () => {
      await replaceAll(how === "replace" ? incoming : combine(before, incoming));
      close();
      toast(how === "replace" ? "Backup restored." : "Backup added.", empty ? {} : { seconds: 15, action: { label: "Undo", run: () => void replaceAll(before).catch(failed) } });
    });

  return (
    <SheetFrame
      title="Restore a backup"
      foot={
        <>
          <button type="button" class={`btn ${how === "replace" && !empty ? "btn-stone btn-harm" : "btn-lit"}`} disabled={busy} onClick={restore}>
            {how === "replace" ? (empty ? "Restore" : "Replace everything") : "Add to my records"}
          </button>
          <button type="button" class="btn btn-bare" onClick={close}>
            Cancel
          </button>
        </>
      }
    >
      <div class="stack">
        <div>
          <p>
            This backup{incoming.profile.name && ` of ${incoming.profile.name}`} holds {contents(incoming)}.{newest && ` The last workout in it is from ${formatDate(newest)}.`}
          </p>
          {skipped > 0 && <p class="field-error">{count(skipped, "record in it is", "records in it are")} damaged and will be left out.</p>}
        </div>
        {!empty && (
          <Choices
            label={`This device already has ${contents(before)}.`}
            value={how}
            options={[
              { value: "add", label: "Add the backup to them" },
              { value: "replace", label: "Replace them" },
            ]}
            onChange={setHow}
          />
        )}
        {!empty && (
          <p class="quiet">
            {how === "add"
              ? "Nothing is counted twice. If a workout is in both, the newer version stays. Your profile and settings stay as they are here."
              : "Everything on this device, settings included, is swapped for what is in the backup. You can undo it right after."}
          </p>
        )}
      </div>
    </SheetFrame>
  );
}

export const backupDate = (at: string, zone: string): string => formatDate(dayIn(at, zone));
