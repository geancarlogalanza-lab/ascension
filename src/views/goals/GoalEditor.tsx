import { useEffect, useRef, useState } from "preact/hooks";
import { newId, saveChallenge, saveMilestone } from "@/data/actions.ts";
import { nowInstant } from "@/data/clock.ts";
import { derived, exercises, settings, today } from "@/data/store.ts";
import { amountOf, isReached, targetOf } from "@/domain/measure.ts";
import type { Challenge, Day, Milestone } from "@/domain/types.ts";
import { LIMITS } from "@/domain/validate.ts";
import { describeMeasure } from "@/domain/words.ts";
import { isChallenge } from "@/ui/goals.tsx";
import { MeasureFields, readMeasure, startMeasure, type MeasureProblem } from "@/ui/measure.tsx";
import { useOnce } from "@/ui/once.ts";
import { Choices, Field, NumberField, TextField } from "@/ui/parts.tsx";
import { confirm, openSheet, SheetFrame, useSheet } from "@/ui/sheet.tsx";
import { toast } from "@/ui/toast.tsx";
import "./goals.css";

export type GoalList = "milestones" | "challenges";

export function openGoalEditor(list: GoalList, goal?: Milestone | Challenge): void {
  const what = list === "milestones" ? "milestone" : "challenge";
  openSheet(() => <GoalEditor list={list} goal={goal} />, { kind: "tall", label: goal ? `Edit ${what}` : `New ${what}` });
}

function GoalEditor({ list, goal }: { list: GoalList; goal?: Milestone | Challenge }) {
  const sheet = useSheet();
  const what = list === "milestones" ? "milestone" : "challenge";
  const now = today.value;
  const { xp } = settings.value;

  const [name, setName] = useState(goal?.name ?? "");
  const [description, setDescription] = useState(goal?.description ?? "");
  const [measure, setMeasure] = useState(() => startMeasure(goal?.measure ?? null));
  const [from, setFrom] = useState<Day | null>(goal && !isChallenge(goal) ? goal.from : null);
  const [startsOn, setStartsOn] = useState<Day>(goal && isChallenge(goal) ? goal.startsOn : now);
  const [deadline, setDeadline] = useState<Day | null>(goal?.deadline ?? null);
  const [reward, setReward] = useState<number | null>(goal?.xp ?? (list === "milestones" ? xp.milestone : xp.challenge));
  const [completion, setCompletion] = useState<Challenge["completion"]>(goal && isChallenge(goal) ? goal.completion : "target");
  const [problem, setProblem] = useState<MeasureProblem | null>(null);
  const [dateError, setDateError] = useState<string | null>(null);
  const { busy, once } = useOnce();
  const body = useRef<HTMLDivElement>(null);

  const state = JSON.stringify([name, description, measure, from, startsOn, deadline, reward, completion]);
  const first = useRef(state);
  const latest = useRef(state);
  latest.current = state;
  useEffect(() => {
    sheet.guard(() => latest.current === first.current || confirm({ title: "Leave without saving?", body: <p>What you entered here will be lost.</p>, confirm: "Leave", cancel: "Keep editing", harm: true }));
  }, []);

  const window = list === "milestones" ? { from, until: null } : { from: startsOn, until: deadline };
  const read = readMeasure(measure);
  const finished = "measure" in read ? read : null;
  // A name is welcome, but the condition already says what this is about.
  const known = finished && (!finished.exercise || finished.measure.exerciseId);
  const suggested = known ? describeMeasure(finished.measure, exercises.value, settings.value) : "";
  const canWindow = measure.metric !== "manual" && measure.metric !== "level";
  const already =
    !goal?.completedAt && known && measure.metric !== "manual" && !(list === "challenges" && (completion === "player" || startsOn > now)) &&
    isReached(amountOf(finished.measure, derived.value.world, window), targetOf(finished.measure, settings.value));

  const save = () => {
    const late = deadline && list === "challenges" && deadline < startsOn ? "The deadline has to come after the start." : null;
    setProblem(finished ? null : "problem" in read ? read.problem : null);
    setDateError(late);
    if (!finished || late || reward === null) {
      requestAnimationFrame(() => body.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    const at = nowInstant();
    const shared = {
      id: goal?.id ?? newId(),
      name: name.trim() || suggested || `${finished.measure.target} on ${finished.exercise}`,
      description: description.trim(),
      measure: finished.measure,
      progress: goal?.progress ?? 0,
      deadline,
      xp: reward,
      createdAt: goal?.createdAt ?? at,
      updatedAt: at,
      completedAt: goal?.completedAt ?? null,
    };
    once(async () => {
      if (list === "milestones") await saveMilestone({ ...shared, from: canWindow ? from : null }, finished.exercise);
      else await saveChallenge({ ...shared, startsOn, completion, endedAt: goal && isChallenge(goal) ? goal.endedAt : null }, finished.exercise);
      sheet.guard(null);
      sheet.close();
      toast(goal ? "Changes saved." : list === "milestones" ? "Milestone created." : "Challenge created.");
    });
  };

  return (
    <SheetFrame
      title={goal ? `Edit ${what}` : `New ${what}`}
      foot={
        <>
          <button type="button" class="btn btn-lit" disabled={busy} onClick={save}>
            {goal ? "Save changes" : `Create ${what}`}
          </button>
          <button type="button" class="btn btn-bare" onClick={sheet.close}>
            Cancel
          </button>
        </>
      }
    >
      <div class="stack" ref={body}>
        <MeasureFields
          draft={measure}
          kind={what}
          window={window}
          problem={problem}
          onChange={(change) => {
            setMeasure((now) => ({ ...now, ...change }));
            setProblem(null);
          }}
        />
        <TextField label="Name" value={name} max={LIMITS.name} onChange={setName} placeholder={suggested || "Give it a name"} />
        <TextField label="Description" value={description} max={LIMITS.description} onChange={setDescription} placeholder="Optional. Why it matters to you" lines />

        {list === "milestones" && canWindow && (
          <Choices
            label="Count"
            value={from === null ? "all" : "now"}
            options={[
              { value: "all", label: "Everything I ever logged" },
              { value: "now", label: from && from !== now ? "From the day I set it" : "From today on" },
            ]}
            onChange={(value) => setFrom(value === "all" ? null : (goal && !isChallenge(goal) && goal.from) || now)}
          />
        )}
        {list === "challenges" && (
          <Choices<Challenge["completion"]>
            label="It is complete"
            value={completion}
            options={[
              { value: "target", label: "When the target is reached" },
              { value: "player", label: "When I say so" },
            ]}
            onChange={setCompletion}
          />
        )}
        <div class="two">
          {list === "challenges" && (
            <Field label="Starts">
              {(id) => <input id={id} class="input" type="date" value={startsOn} onChange={(event) => (event.currentTarget.value ? setStartsOn(event.currentTarget.value) : (event.currentTarget.value = startsOn))} />}
            </Field>
          )}
          <Field label="Deadline" error={dateError} hint={deadline ? undefined : "Optional"}>
            {(id, note) => (
              <span class="date-clear">
                <input
                  id={id}
                  class="input"
                  type="date"
                  value={deadline ?? ""}
                  aria-describedby={note}
                  aria-invalid={Boolean(dateError)}
                  onChange={(event) => {
                    setDeadline(event.currentTarget.value || null);
                    setDateError(null);
                  }}
                />
                {deadline && (
                  <button type="button" class="link" onClick={() => setDeadline(null)}>
                    Clear
                  </button>
                )}
              </span>
            )}
          </Field>
          {xp.on && <NumberField label="Reward" value={reward} max={LIMITS.xp} unit="XP" onChange={setReward} error={reward === null ? "Set a reward. Zero is fine." : null} />}
        </div>
        {deadline && <p class="quiet">Nothing is taken away if the deadline passes. It only stops counting for challenges.</p>}
        {already && <p>You are already there. It completes as soon as you save it.</p>}
      </div>
    </SheetFrame>
  );
}
