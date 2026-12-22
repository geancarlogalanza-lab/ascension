import { useState } from "preact/hooks";
import { completeGoal, deleteGoal, deletingGoal, endChallenge, reopenGoal, restoreGoal, resumeChallenge, setProgress } from "@/data/actions.ts";
import { derived, exercises, preview, settings, sources, today } from "@/data/store.ts";
import { challengeState } from "@/domain/measure.ts";
import { addDays, dayIn, formatDate, formatRange } from "@/domain/time.ts";
import type { Challenge, Id, Milestone } from "@/domain/types.ts";
import { LIMITS } from "@/domain/validate.ts";
import { describeAmount, describeMeasure } from "@/domain/words.ts";
import { consequences } from "@/ui/consequences.tsx";
import { isChallenge, timeLeft } from "@/ui/goals.tsx";
import { Icon } from "@/ui/Icon.tsx";
import { Field, parseNumber, Slits, Xp } from "@/ui/parts.tsx";
import { confirm, openSheet, SheetFrame, useSheet } from "@/ui/sheet.tsx";
import { failed, toast } from "@/ui/toast.tsx";
import { openGoalEditor, type GoalList } from "./GoalEditor.tsx";
import "./goals.css";

export function openGoal(list: GoalList, id: Id): void {
  openSheet(() => <GoalSheet list={list} id={id} />, { label: list === "milestones" ? "Milestone" : "Challenge" });
}

function GoalSheet({ list, id }: { list: GoalList; id: Id }) {
  const { close } = useSheet();
  const goal: Milestone | Challenge | undefined = sources.value[list].find((one) => one.id === id);
  if (!goal) {
    return (
      <SheetFrame title={list === "milestones" ? "Milestone" : "Challenge"}>
        <p class="quiet">This was deleted.</p>
      </SheetFrame>
    );
  }
  const { xp, timeZone } = settings.value;
  const now = today.value;
  const { amount, share, reached } = derived.value.goal(goal);
  const challenge = isChallenge(goal) ? goal : null;
  const state = challenge ? challengeState(challenge, now) : goal.completedAt ? "completed" : "active";
  const open = state === "active" || state === "upcoming";
  const manual = goal.measure.metric === "manual";
  const left = open ? timeLeft(goal.deadline, now) : "";
  const objective = describeMeasure(goal.measure, exercises.value, settings.value);

  const finish = async () => {
    if (!reached && !manual) {
      const sure = await confirm({
        title: "Mark it as done?",
        body: <p>You are at {describeAmount(goal.measure, amount, settings.value)}. It is your goal, so you decide when it is done.</p>,
        confirm: "Mark as done",
      });
      if (!sure) return;
    }
    close();
    completeGoal(list, id).catch(failed);
  };
  const reopen = async () => {
    const lines = consequences(preview((current) => ({ ...current, [list]: (current[list] as (Milestone | Challenge)[]).map((one) => (one.id === id ? { ...one, completedAt: null } : one)) })));
    if (lines.length && !(await confirm({ title: "Open it again?", body: lines.map((line) => <p key={line}>{line}</p>), confirm: "Open again", harm: true }))) return;
    reopenGoal(list, id).then(() => toast("Open again.", { about: id }), failed);
  };
  const remove = async () => {
    const lines = consequences(preview(deletingGoal(list, id)));
    const sure = await confirm({
      title: `Delete ${goal.name}?`,
      body: (
        <>
          <p>Your workouts stay exactly as they are.</p>
          {lines.map((line) => (
            <p key={line}>{line}</p>
          ))}
        </>
      ),
      confirm: list === "milestones" ? "Delete milestone" : "Delete challenge",
      cancel: "Keep it",
      harm: true,
    });
    if (!sure) return;
    try {
      await deleteGoal(list, id);
      close();
      const undo = () => void (isChallenge(goal) ? restoreGoal("challenges", goal) : restoreGoal("milestones", goal)).catch(failed);
      toast(list === "milestones" ? "Milestone deleted." : "Challenge deleted.", { action: { label: "Undo", run: undo } });
    } catch (error) {
      failed(error);
    }
  };

  return (
    <SheetFrame
      title={goal.name}
      foot={
        <>
          {state === "active" && (
            <button type="button" class={`btn ${reached ? "btn-lit" : "btn-stone"}`} onClick={() => void finish()}>
              <Icon name="check" size={20} />
              {reached && challenge ? "Complete challenge" : "Mark as done"}
            </button>
          )}
          <button
            type="button"
            class="btn btn-stone"
            onClick={() => {
              close();
              openGoalEditor(list, goal);
            }}
          >
            <Icon name="edit" size={20} />
            Edit
          </button>
          {/* When the condition is met, it would complete again right away. */}
          {state === "completed" && (!reached || challenge?.completion === "player") && (
            <button type="button" class="btn btn-bare" onClick={() => void reopen()}>
              Open again
            </button>
          )}
          {challenge && open && (
            <button type="button" class="btn btn-bare" onClick={() => void endChallenge(id).then(() => toast("Challenge ended. You can pick it up again.", { about: id, action: { label: "Undo", run: () => void resumeChallenge(id, challenge.deadline).catch(failed) } }), failed)}>
              End it
            </button>
          )}
          <button type="button" class="btn btn-bare btn-harm foot-end" onClick={() => void remove()} aria-label="Delete">
            <Icon name="trash" size={20} />
          </button>
        </>
      }
    >
      <div class="stack goal-sheet">
        {(goal.description || objective.toLowerCase() !== goal.name.toLowerCase()) && (
          <div>
            {objective.toLowerCase() !== goal.name.toLowerCase() && <p class="goal-objective">{objective}</p>}
            {goal.description && <p class="quiet">{goal.description}</p>}
          </div>
        )}
        <div class="goal-amount">
          <Slits tall share={state === "completed" ? 1 : share} label="Progress" />
          <p class="numbers">{describeAmount(goal.measure, amount, settings.value)}</p>
        </div>
        {manual && open && <Progress key={goal.progress} list={list} goal={goal} />}
        <dl class="facts">
          {challenge && (
            <div>
              <dt>Runs</dt>
              <dd>{challenge.deadline ? formatRange(challenge.startsOn, challenge.deadline, now) : `From ${formatDate(challenge.startsOn)}`}</dd>
            </div>
          )}
          {!challenge && goal.deadline && (
            <div>
              <dt>Deadline</dt>
              <dd>{formatDate(goal.deadline)}</dd>
            </div>
          )}
          {left && (
            <div>
              <dt>Time</dt>
              <dd>{left}</dd>
            </div>
          )}
          {!challenge && "from" in goal && goal.from && (
            <div>
              <dt>Counted from</dt>
              <dd>{formatDate(goal.from)}</dd>
            </div>
          )}
          {goal.completedAt && (
            <div>
              <dt>Completed</dt>
              <dd>{formatDate(dayIn(goal.completedAt, timeZone))}</dd>
            </div>
          )}
          {xp.on && (
            <div>
              <dt>Reward</dt>
              <dd>
                <Xp amount={goal.xp} />
              </dd>
            </div>
          )}
        </dl>
        {challenge && (state === "missed" || state === "ended") && <Resume challenge={challenge} missed={state === "missed"} />}
        {challenge?.completion === "player" && state === "active" && <p class="quiet">{reached ? "You reached the target. Complete it whenever you are ready." : "This one waits for you to call it complete."}</p>}
      </div>
    </SheetFrame>
  );
}

/** Moves a manual goal forward: one step, or straight to a number. */
function Progress({ list, goal }: { list: GoalList; goal: Milestone | Challenge }) {
  const [text, setText] = useState(String(goal.progress));
  const value = parseNumber(text);
  const fine = value !== null && !Number.isNaN(value) && value <= LIMITS.target;
  const unit = goal.measure.label;
  const save = (next: number) => void setProgress(list, goal.id, next).catch(failed);
  return (
    <Field label={unit ? `Progress in ${unit}` : "Progress"} error={fine ? null : "Use a number."}>
      {(id, note) => (
        <form
          class="goal-progress"
          onSubmit={(event) => {
            event.preventDefault();
            if (fine) save(value);
          }}
        >
          <button type="button" class="btn btn-stone btn-icon" disabled={goal.progress <= 0} onClick={() => save(Math.max(0, goal.progress - 1))} aria-label="One less">
            <svg class="icon" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">
              <path d="M5 12h14" />
            </svg>
          </button>
          <input id={id} class="input numbers" type="text" inputMode="decimal" autocomplete="off" maxLength={9} value={text} aria-describedby={note} aria-invalid={!fine} onInput={(event) => setText(event.currentTarget.value)} onFocus={(event) => event.currentTarget.select()} />
          <button type="button" class="btn btn-stone btn-icon" onClick={() => save(goal.progress + 1)} aria-label="One more">
            <Icon name="plus" size={20} />
          </button>
          <button type="submit" class="btn btn-stone" disabled={!fine || value === goal.progress}>
            Save
          </button>
        </form>
      )}
    </Field>
  );
}

function Resume({ challenge, missed }: { challenge: Challenge; missed: boolean }) {
  const [until, setUntil] = useState(addDays(today.value, 14));
  const needsDate = Boolean(challenge.deadline && challenge.deadline < today.value);
  return (
    <div class="goal-resume">
      <p>{missed ? "Time ran out on this one. Nothing was lost, and you can give it more time." : "You ended this one. You can pick it up again."}</p>
      <div class="goal-resume-row">
        {needsDate && <input class="input" type="date" aria-label="New deadline" min={today.value} value={until} onChange={(event) => event.currentTarget.value && setUntil(event.currentTarget.value)} />}
        <button type="button" class="btn btn-stone" onClick={() => void resumeChallenge(challenge.id, needsDate ? until : challenge.deadline).then(() => toast("The challenge is running again.", { about: challenge.id }), failed)}>
          {needsDate ? "Give it more time" : "Pick it up again"}
        </button>
      </div>
    </div>
  );
}
