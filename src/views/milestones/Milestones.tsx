import { derived, exercises, settings, sources, today } from "@/data/store.ts";
import { dayIn, formatDate } from "@/domain/time.ts";
import type { Milestone } from "@/domain/types.ts";
import { describeAmount, describeGoal } from "@/domain/words.ts";
import { Arch } from "@/ui/Arch.tsx";
import { timeLeft } from "@/ui/goals.tsx";
import { Icon } from "@/ui/Icon.tsx";
import { Empty, PageHead, Slits, Xp } from "@/ui/parts.tsx";
import { openGoalEditor } from "@/views/goals/GoalEditor.tsx";
import { openGoal } from "@/views/goals/GoalSheet.tsx";
import "@/views/goals/goals.css";

/** A way up: what is reached lies below, what is still open waits above it. */
export default function Milestones() {
  const all = sources.value.milestones;
  const open = all.filter((one) => !one.completedAt).sort((a, b) => derived.value.goal(b).share - derived.value.goal(a).share || (a.createdAt < b.createdAt ? 1 : -1));
  const done = all.filter((one) => one.completedAt).sort((a, b) => (a.completedAt! < b.completedAt! ? 1 : -1));
  const create = (
    <button type="button" class={`btn ${all.length ? "btn-stone" : "btn-lit"}`} onClick={() => openGoalEditor("milestones")}>
      <Icon name="plus" />
      New milestone
    </button>
  );
  return (
    <div class="page">
      <PageHead title="Milestones" note="Points on your own way up. You choose them, and nobody else adds any." avatar="companion">
        {all.length > 0 && create}
      </PageHead>
      {!all.length && (
        <Empty icon="peak" title="No milestones yet" action={create}>
          A number of workouts, a weight, a streak, or anything you count yourself. Most of them keep track on their own.
        </Empty>
      )}
      {open.length > 0 && (
        <ol class="ascent">
          {/* The highest point first: the furthest goal is at the top, the next one is the lowest open step. */}
          {[...open].reverse().map((one) => (
            <Step key={one.id} milestone={one} />
          ))}
        </ol>
      )}
      {done.length > 0 && (
        <section aria-labelledby="reached">
          <h2 class="display ascent-line" id="reached">
            Reached
          </h2>
          <ol class="ascent ascent-done">
            {done.map((one) => (
              <Step key={one.id} milestone={one} />
            ))}
          </ol>
        </section>
      )}
    </div>
  );
}

function Step({ milestone }: { milestone: Milestone }) {
  const { amount, share } = derived.value.goal(milestone);
  const done = milestone.completedAt;
  const left = done ? "" : timeLeft(milestone.deadline, today.value);
  return (
    <li data-done={Boolean(done) || undefined}>
      <button type="button" class="step" onClick={() => openGoal("milestones", milestone.id)}>
        <Arch state={done ? "lit" : "dark"}>{done ? <Icon name="check" size={22} /> : <span class="numbers">{Math.floor(share * 100)}%</span>}</Arch>
        <span class="step-text">
          <span class="step-name">{milestone.name}</span>
          <span class="quiet small">{describeGoal(milestone, exercises.value, settings.value)}</span>
          {!done && (
            <>
              <Slits share={share} label={milestone.name} />
              <span class="step-facts small quiet numbers">
                <span>{describeAmount(milestone.measure, amount, settings.value)}</span>
                {left && <span>{left}</span>}
              </span>
            </>
          )}
        </span>
        <span class="step-end">
          {settings.value.xp.on && <Xp amount={milestone.xp} />}
          {done && <span class="small quiet">{formatDate(dayIn(done, settings.value.timeZone))}</span>}
        </span>
      </button>
    </li>
  );
}
