import { useMemo, useState } from "preact/hooks";
import { go } from "@/app/router.ts";
import { findExercise, goBack, nameKey, renameExercise, renamingExercise } from "@/data/actions.ts";
import { exercises, preview, sources, training } from "@/data/store.ts";
import type { Id } from "@/domain/types.ts";
import { LIMITS } from "@/domain/validate.ts";
import { count } from "@/domain/words.ts";
import { consequences } from "@/ui/consequences.tsx";
import { useOnce } from "@/ui/once.ts";
import { TextField } from "@/ui/parts.tsx";
import { openSheet, SheetFrame, useSheet } from "@/ui/sheet.tsx";
import { failed, toast } from "@/ui/toast.tsx";

export function openRename(id: Id): void {
  openSheet(() => <Rename id={id} />, { label: "Rename exercise" });
}

/** Gives an exercise another name. A name that is already used joins the two histories. */
function Rename({ id }: { id: Id }) {
  const { close } = useSheet();
  const { busy, once } = useOnce();
  const [old] = useState(() => exercises.peek().find((one) => one.id === id)?.name ?? "");
  const [name, setName] = useState(old);
  const twin = findExercise(exercises.value, name);
  const joins = twin && twin.id !== id ? twin : null;
  const lines = useMemo(() => (joins ? consequences(preview(renamingExercise(id, name))) : []), [joins?.id]);
  const same = !nameKey(name) || name.trim() === old;

  const save = () =>
    once(async () => {
      const before = sources.peek();
      await renameExercise(id, name);
      close();
      if (!joins) return void toast("Exercise renamed.");
      const after = sources.peek();
      const undo = () =>
        void goBack(before, after).then((back) => {
          if (!back) return void toast("Something else was saved since then, so they stay joined.");
          toast(`${old} is its own exercise again.`);
          go("stats", id);
        }, failed);
      toast(`Joined with ${joins.name}.`, { seconds: 12, action: { label: "Undo", run: undo } });
      go("stats", joins.id);
    });

  return (
    <SheetFrame
      title={`Rename ${old}`}
      foot={
        <>
          <button type="button" class={`btn ${joins ? "btn-stone btn-harm" : "btn-lit"}`} disabled={same || busy} onClick={save}>
            {joins ? "Join the two" : "Rename"}
          </button>
          <button type="button" class="btn btn-bare" onClick={close}>
            Cancel
          </button>
        </>
      }
    >
      <form
        class="stack"
        onSubmit={(event) => {
          event.preventDefault();
          if (!same && !joins) save();
        }}
      >
        <TextField label="Name" value={name} max={LIMITS.name} onChange={setName} focus hint={joins ? undefined : "Every workout with this exercise shows the new name."} />
        {joins && (
          <div>
            <p>
              You already have {joins.name}, with {count(training.value.exercises.get(joins.id)?.sessions.length ?? 0, "workout", "workouts")}. The two become one exercise. You can undo that right after, but not later.
            </p>
            {lines.map((line) => (
              <p key={line} class="quiet">
                {line}
              </p>
            ))}
          </div>
        )}
      </form>
    </SheetFrame>
  );
}
