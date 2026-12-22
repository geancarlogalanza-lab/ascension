import { useState } from "preact/hooks";
import { findExercise } from "@/data/actions.ts";
import { derived, exercises, settings } from "@/data/store.ts";
import { amountOf, METRICS, type Window } from "@/domain/measure.ts";
import type { Measure, Metric, Unit } from "@/domain/types.ts";
import { LIMITS } from "@/domain/validate.ts";
import { describeAmount, exerciseName } from "@/domain/words.ts";
import { ExercisePicker } from "@/views/log/ExercisePicker.tsx";
import { Choices, Field, parseNumber, TextField } from "./parts.tsx";

/* What a milestone, a challenge or an achievement counts. The three editors share these fields. */

export type MeasureDraft = { metric: Metric; target: string; exercise: string; unit: Unit; label: string };
type Kind = (typeof METRICS)[Metric]["offeredTo"][number];

export const startMeasure = (measure: Measure | null): MeasureDraft => ({
  metric: measure?.metric ?? "workouts",
  target: measure ? String(measure.target) : "",
  exercise: measure?.exerciseId ? exerciseName(exercises.peek(), measure.exerciseId) : "",
  unit: measure?.unit ?? settings.peek().unit,
  label: measure?.label ?? "",
});

export type MeasureProblem = { field: "target" | "exercise"; message: string };

/** The finished condition, or what is still wrong with it. */
export function readMeasure(draft: MeasureDraft): { measure: Measure; exercise: string } | { problem: MeasureProblem } {
  const { metric } = draft;
  const target = parseNumber(draft.target);
  const { needsExercise } = METRICS[metric];
  if (needsExercise && !draft.exercise.trim()) return { problem: { field: "exercise", message: "Choose which exercise this is about." } };
  if (target === null || Number.isNaN(target) || target <= 0) return { problem: { field: "target", message: "Set a number to reach." } };
  if (target > LIMITS.target) return { problem: { field: "target", message: `Keep it under ${LIMITS.target.toLocaleString("en-US")}.` } };
  if (metric !== "weight" && metric !== "manual" && !Number.isInteger(target)) return { problem: { field: "target", message: "Use a whole number." } };
  const measure: Measure = { metric, target };
  if (needsExercise) {
    const known = findExercise(exercises.peek(), draft.exercise);
    if (known) measure.exerciseId = known.id;
  }
  if (metric === "weight") measure.unit = draft.unit;
  if (metric === "manual" && draft.label.trim()) measure.label = draft.label.trim();
  return { measure, exercise: needsExercise ? draft.exercise : "" };
}

type Props = { draft: MeasureDraft; onChange: (change: Partial<MeasureDraft>) => void; kind: Kind; window?: Window; problem: MeasureProblem | null };

export function MeasureFields({ draft, onChange: set, kind, window, problem }: Props) {
  const [picking, setPicking] = useState(false);
  const { streak } = settings.value;
  const info = METRICS[draft.metric];
  const read = readMeasure(draft);
  const measure = "measure" in read ? read.measure : null;
  const amount = measure && draft.metric !== "manual" && (!info.needsExercise || measure.exerciseId) ? amountOf(measure, derived.value.world, window) : null;

  const label = {
    weight: "Weight to reach",
    reps: "Reps to reach",
    level: "Level to reach",
    streak: streak.mode === "weeks" ? "Weeks in a row" : "Training days in a row",
    manual: "Target",
  }[draft.metric as string] ?? "How many";

  return (
    <>
      <Field label="What counts">
        {(id) => (
          <select id={id} class="input" value={draft.metric} onChange={(event) => set({ metric: event.currentTarget.value as Metric })}>
            {(Object.keys(METRICS) as Metric[])
              .filter((metric) => METRICS[metric].offeredTo.includes(kind))
              .map((metric) => (
                <option key={metric} value={metric}>
                  {METRICS[metric].label}
                </option>
              ))}
          </select>
        )}
      </Field>
      {info.needsExercise && (
        <Field label="Exercise" error={problem?.field === "exercise" ? problem.message : null}>
          {(id) =>
            picking || !draft.exercise ? (
              <ExercisePicker
                key={picking ? "open" : "start"}
                value={draft.exercise}
                focus={picking}
                invalid={problem?.field === "exercise"}
                onPick={(exercise) => {
                  setPicking(false);
                  set({ exercise: findExercise(exercises.peek(), exercise)?.name ?? exercise });
                }}
                onCancel={() => setPicking(false)}
              />
            ) : (
              <button id={id} type="button" class="input as-button" onClick={() => setPicking(true)}>
                {draft.exercise}
              </button>
            )
          }
        </Field>
      )}
      <div class="two">
        <Field
          label={label}
          error={problem?.field === "target" ? problem.message : null}
          hint={amount !== null && measure ? `Right now: ${describeAmount(measure, amount, settings.value)}` : draft.metric === "manual" ? "You update the progress yourself." : undefined}
        >
          {(id, note) => (
            <input
              id={id}
              class="input numbers"
              type="text"
              inputMode={draft.metric === "weight" || draft.metric === "manual" ? "decimal" : "numeric"}
              autocomplete="off"
              maxLength={9}
              value={draft.target}
              aria-describedby={note}
              aria-invalid={problem?.field === "target"}
              onInput={(event) => set({ target: event.currentTarget.value })}
            />
          )}
        </Field>
        {draft.metric === "weight" && (
          <Choices<Unit>
            label="Unit"
            value={draft.unit}
            options={[
              { value: "kg", label: "kg" },
              { value: "lb", label: "lb" },
            ]}
            onChange={(unit) => set({ unit })}
          />
        )}
        {draft.metric === "manual" && <TextField label="Unit" value={draft.label} max={24} onChange={(unit) => set({ label: unit })} placeholder="pages, km, classes" />}
      </div>
    </>
  );
}
