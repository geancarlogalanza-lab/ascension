import { useEffect, useRef, useState } from "preact/hooks";
import { findExercise, saveWorkout } from "@/data/actions.ts";
import { derived, exercises, settings, sources, today, training } from "@/data/store.ts";
import { addDays, formatShort } from "@/domain/time.ts";
import type { Day, Id } from "@/domain/types.ts";
import { LIMITS } from "@/domain/validate.ts";
import { count, integer, summarizeSets } from "@/domain/words.ts";
import { toShow } from "@/rewards/show.ts";
import { Icon } from "@/ui/Icon.tsx";
import { useOnce } from "@/ui/once.ts";
import { Field, TextField } from "@/ui/parts.tsx";
import { confirm, openSheet, SheetFrame, useSheet } from "@/ui/sheet.tsx";
import { toast } from "@/ui/toast.tsx";
import {
  dropDraft,
  emptyEntry,
  emptySet,
  findProblem,
  fromWorkout,
  isBlank,
  keepDraft,
  keptDraft,
  lastSession,
  newDraft,
  repeated,
  sameDraft,
  toSave,
  toSets,
  type Draft,
  type EntryDraft,
  type Problem,
  type SetDraft,
} from "./draft.ts";
import { ExercisePicker } from "./ExercisePicker.tsx";
import "./log.css";

type Options = { day?: Day; id?: Id; repeat?: Id };

export function openEditor(options: Options): void {
  openSheet(() => <Editor {...options} />, { kind: "tall", label: options.id ? "Edit workout" : "Log workout" });
}

function startFrom({ day, id, repeat }: Options): { draft: Draft; restored: boolean } {
  const find = (one: Id) => sources.peek().workouts.find((workout) => workout.id === one);
  const old = id && find(id);
  if (old) return { draft: fromWorkout(old), restored: false };
  const source = repeat && find(repeat);
  if (source) return { draft: { ...newDraft(today.peek()), name: source.name, entries: repeated(source) }, restored: false };
  const kept = keptDraft();
  if (kept && !find(kept.id)) return { draft: { ...kept, day: day ?? (kept.day > today.peek() ? today.peek() : kept.day) }, restored: true };
  return { draft: newDraft(day ?? today.peek()), restored: false };
}

function Editor(options: Options) {
  const sheet = useSheet();
  const editing = Boolean(options.id);
  const [{ draft: first, restored }] = useState(() => startFrom(options));
  const [draft, setDraft] = useState(first);
  const [notice, setNotice] = useState(restored);
  const [problem, setProblem] = useState<Problem | null>(null);
  const { busy, once } = useOnce();
  const form = useRef<HTMLFormElement>(null);
  const latest = useRef(draft);
  latest.current = draft;

  const set = (change: Partial<Draft>) => setDraft((now) => ({ ...now, ...change }));
  const setEntry = (id: Id, change: (entry: EntryDraft) => EntryDraft) => {
    setProblem(null);
    setDraft((now) => ({ ...now, entries: now.entries.map((entry) => (entry.id === id ? change(entry) : entry)) }));
  };

  useEffect(() => {
    if (!editing) keepDraft(draft);
  }, [draft]);
  useEffect(() => {
    sheet.guard(async () => {
      if (!editing) {
        if (!isBlank(latest.current)) toast("Kept for later. It will be here when you log your next workout.");
        return true;
      }
      if (sameDraft(latest.current, first)) return true;
      return confirm({ title: "Leave without saving?", body: <p>The changes you made to this workout will be lost.</p>, confirm: "Leave", cancel: "Keep editing", harm: true });
    });
  }, []);

  const save = () => {
    // The picker may have handed over a name in the same tap.
    const draft = latest.current;
    const found = findProblem(draft);
    if (found) {
      setProblem(found);
      requestAnimationFrame(() => form.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    once(async () => {
      const outcome = await saveWorkout(toSave(draft));
      if (!editing) dropDraft();
      sheet.guard(null);
      sheet.close();
      const { xp } = settings.peek();
      const { net, level } = outcome;
      if (editing) toast(net < 0 && xp.on ? `Workout saved. Your total went down by ${integer(-net)} XP${level.to < level.from ? `, to level ${level.to}` : ""}.` : "Workout saved.", { seconds: net < 0 ? 7 : 4 });
      else if (!xp.on) toast("Workout logged.");
      else if (!toShow(outcome, derived.peek())?.gain) {
        const { perDay } = xp.rules[xp.rules.length - 1]!;
        toast(perDay ? `Workout logged. ${perDay === 1 ? "One workout" : `${perDay} workouts`} a day earns XP, so this one adds none.` : "Workout logged.", { seconds: 6 });
      }
    });
  };

  const startOver = () => {
    dropDraft();
    setNotice(false);
    setProblem(null);
    setDraft(newDraft(options.day ?? today.peek()));
  };

  return (
    <SheetFrame
      title={editing ? "Edit workout" : "Log workout"}
      foot={
        <>
          <button type="button" class="btn btn-lit" disabled={busy} onClick={save} title="Ctrl + Enter">
            {editing ? "Save changes" : "Log workout"}
          </button>
          <button type="button" class="btn btn-bare" onClick={sheet.close}>
            Cancel
          </button>
        </>
      }
    >
      <form
        ref={form}
        class="stack"
        onSubmit={(event) => event.preventDefault()}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) save();
        }}
      >
        {notice && (
          <p class="editor-notice">
            Your unfinished workout is back.
            <button type="button" class="link" onClick={startOver}>
              Start over
            </button>
          </p>
        )}
        <When day={draft.day} onChange={(day) => set({ day })} />
        <Name draft={draft} set={set} />

        <section class="entries" aria-labelledby="exercises">
          <h3 id="exercises">
            Exercises <span class="quiet">optional</span>
          </h3>
          {draft.entries.map((entry) => (
            <Entry
              key={entry.id}
              entry={entry}
              draft={draft}
              problem={problem?.entry === entry.id ? problem : null}
              onChange={(change) => setEntry(entry.id, change)}
              onRemove={() => {
                setProblem(null);
                set({ entries: draft.entries.filter((one) => one.id !== entry.id) });
              }}
            />
          ))}
          {draft.entries.length < LIMITS.entries && (
            <button type="button" class="btn btn-stone btn-wide" onClick={() => set({ entries: [...draft.entries, emptyEntry()] })}>
              <Icon name="plus" />
              Add exercise
            </button>
          )}
        </section>

        <TextField label="Notes" lines value={draft.notes} max={LIMITS.notes} onChange={(notes) => set({ notes })} placeholder="How it went, what to remember" />
      </form>
    </SheetFrame>
  );
}

function When({ day, onChange }: { day: Day; onChange: (day: Day) => void }) {
  const now = today.value;
  const yesterday = addDays(now, -1);
  return (
    <Field label="When">
      {(id) => (
        <div class="when">
          {[
            { value: now, label: "Today" },
            { value: yesterday, label: "Yesterday" },
          ].map((option) => (
            <button key={option.value} type="button" class="choice" aria-pressed={day === option.value} onClick={() => onChange(option.value)}>
              {option.label}
            </button>
          ))}
          <input
            id={id}
            class="input"
            type="date"
            max={now}
            value={day}
            aria-label="Date"
            onChange={(event) => {
              const next = event.currentTarget.value;
              if (next && next <= now) onChange(next);
              else {
                event.currentTarget.value = day;
                if (next > now) toast("That day is still ahead. Log a workout once it happened.");
              }
            }}
          />
        </div>
      )}
    </Field>
  );
}

/** Names used lately, and the exercises that went with them. Suggestions only ever come from the player's own log. */
function Name({ draft, set }: { draft: Draft; set: (change: Partial<Draft>) => void }) {
  const recent: string[] = [];
  const { workouts } = training.value;
  for (let i = workouts.length - 1; i >= 0 && i > workouts.length - 60 && recent.length < 5; i--) {
    const { name } = workouts[i]!;
    if (name && !recent.includes(name)) recent.push(name);
  }
  const blank = !draft.entries.some((entry) => entry.exercise.trim());
  const before = blank && draft.name.trim() ? workouts.findLast((one) => one.id !== draft.id && one.day <= draft.day && one.name === draft.name.trim() && one.entries.length > 0) : undefined;
  return (
    <div class="editor-name">
      <TextField label="Name" value={draft.name} max={LIMITS.name} focus onChange={(name) => set({ name })} placeholder="Workout" />
      {recent.length > 0 && (
        <div class="choices" role="group" aria-label="Names you used lately">
          {recent.map((name) => (
            <button key={name} type="button" class="choice" aria-pressed={draft.name === name} onClick={() => set({ name: draft.name === name ? "" : name })}>
              {name}
            </button>
          ))}
        </div>
      )}
      {before && (
        <button type="button" class="btn btn-stone btn-small editor-copy" onClick={() => set({ entries: repeated(before) })}>
          <Icon name="copy" size={19} />
          Copy {count(before.entries.length, "exercise", "exercises")} from {formatShort(before.day, today.value)}
        </button>
      )}
    </div>
  );
}

type EntryProps = { entry: EntryDraft; draft: Draft; problem: Problem | null; onChange: (change: (entry: EntryDraft) => EntryDraft) => void; onRemove: () => void };

function Entry({ entry, draft, problem, onChange, onRemove }: EntryProps) {
  const [naming, setNaming] = useState(!entry.exercise);
  const [noting, setNoting] = useState(Boolean(entry.note));
  const card = useRef<HTMLDivElement>(null);
  const last = entry.exercise ? lastSession(entry.exercise, draft.day, draft.id) : null;
  const label = entry.exercise || "New exercise";

  const pick = (name: string) => {
    const known = findExercise(exercises.peek(), name);
    const previous = lastSession(name, draft.day, draft.id);
    setNaming(false);
    onChange((now) => ({ ...now, exercise: known?.name ?? name, unit: now.sets.some((set) => set.weight) ? now.unit : (previous?.unit ?? now.unit), sets: now.sets.length ? now.sets : [emptySet()] }));
    requestAnimationFrame(() => card.current?.querySelector<HTMLElement>(".set input")?.focus());
  };
  const setSet = (key: string, change: Partial<SetDraft>) => onChange((now) => ({ ...now, sets: now.sets.map((set) => (set.key === key ? { ...set, ...change } : set)) }));
  const addSet = () => {
    if (entry.sets.length >= LIMITS.sets) return;
    onChange((now) => {
      const previous = now.sets[now.sets.length - 1];
      return { ...now, sets: [...now.sets, previous ? { ...emptySet(), weight: previous.weight, reps: previous.reps } : emptySet()] };
    });
  };
  /** Enter moves on: from weight to reps, from reps to the next set, and past the last one to a new set. */
  const next = (event: KeyboardEvent) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const inputs = [...card.current!.querySelectorAll<HTMLInputElement>(".set input")];
    const at = inputs.indexOf(event.currentTarget as HTMLInputElement);
    if (at < inputs.length - 1) return inputs[at + 1]!.focus();
    addSet();
    requestAnimationFrame(() => [...card.current!.querySelectorAll<HTMLInputElement>(".set input")].at(-2)?.focus());
  };

  return (
    <div class="entry panel" ref={card} role="group" aria-label={label}>
      <header>
        {naming ? (
          <ExercisePicker value={entry.exercise} invalid={problem?.field === "exercise"} onPick={pick} onCancel={() => (entry.exercise ? setNaming(false) : onRemove())} />
        ) : (
          <button type="button" class="entry-name" onClick={() => setNaming(true)} title="Choose another exercise">
            {entry.exercise}
          </button>
        )}
        <button type="button" class="btn btn-bare btn-icon" onClick={onRemove} aria-label={`Remove ${label}`}>
          <Icon name="trash" size={20} />
        </button>
      </header>
      {!naming && (
        <>
          {last && (
            <p class="entry-last">
              <span>
                {formatShort(last.day, today.value)}: {summarizeSets(last)}
              </span>
              <button type="button" class="link" onClick={() => onChange((now) => ({ ...now, unit: last.unit, sets: toSets(last.sets) }))}>
                Use these sets
              </button>
            </p>
          )}
          {entry.sets.length > 0 && (
            <ol class="sets">
              {entry.sets.map((set, i) => {
                const wrong = problem?.set === set.key ? problem.field : null;
                const input = (field: "weight" | "reps", unit: string) => (
                  <label class="with-unit">
                    <span class="sr">{`${field === "weight" ? "Weight" : "Reps"}, set ${i + 1}`}</span>
                    <input
                      class="input numbers"
                      type="text"
                      inputMode={field === "weight" ? "decimal" : "numeric"}
                      enterkeyhint="next"
                      autocomplete="off"
                      maxLength={7}
                      value={set[field]}
                      aria-invalid={wrong === field}
                      onInput={(event) => setSet(set.key, { [field]: event.currentTarget.value })}
                      onFocus={(event) => event.currentTarget.select()}
                      onKeyDown={next}
                    />
                    <span class="unit">{unit}</span>
                  </label>
                );
                return (
                  <li key={set.key} class="set">
                    <span class="set-number numbers">{i + 1}</span>
                    {input("weight", entry.unit)}
                    {input("reps", "reps")}
                    <button type="button" class="btn btn-bare btn-icon" onClick={() => onChange((now) => ({ ...now, sets: now.sets.filter((one) => one.key !== set.key) }))} aria-label={`Remove set ${i + 1}`}>
                      <Icon name="close" size={18} />
                    </button>
                  </li>
                );
              })}
            </ol>
          )}
          {problem && (
            <p class="field-error" role="alert">
              {problem.message}
            </p>
          )}
          <div class="entry-actions">
            <button type="button" class="btn btn-stone btn-small" onClick={addSet}>
              <Icon name="plus" size={18} />
              {entry.sets.length ? "Set" : "Add sets"}
            </button>
            <button type="button" class="btn btn-bare btn-small" onClick={() => onChange((now) => ({ ...now, unit: now.unit === "kg" ? "lb" : "kg" }))} aria-label={`Weights are in ${entry.unit === "kg" ? "kilograms" : "pounds"}. Switch.`}>
              {entry.unit === "kg" ? "Use lb" : "Use kg"}
            </button>
            {!noting && (
              <button type="button" class="btn btn-bare btn-small" onClick={() => setNoting(true)}>
                Add note
              </button>
            )}
          </div>
          {noting && <TextField label={`Note on ${entry.exercise}`} value={entry.note} max={LIMITS.description} onChange={(note) => onChange((now) => ({ ...now, note }))} />}
        </>
      )}
      {naming && problem?.field === "exercise" && (
        <p class="field-error" role="alert">
          {problem.message}
        </p>
      )}
    </div>
  );
}
