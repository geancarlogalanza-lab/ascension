import { showGoal } from "@/app/open.ts";
import { derived, settings, sources, today } from "@/data/store.ts";
import { challengeState } from "@/domain/measure.ts";
import { daysBetween, formatShort } from "@/domain/time.ts";
import type { Challenge, Day, Milestone } from "@/domain/types.ts";
import { count, describeAmount } from "@/domain/words.ts";
import { Icon } from "./Icon.tsx";
import { Slits } from "./parts.tsx";

export const isChallenge = (goal: Milestone | Challenge): goal is Challenge => "startsOn" in goal;

/** "9 days left". A deadline that has passed is a plain fact, not a failure. */
export function timeLeft(deadline: Day | null, now: Day): string {
  if (!deadline) return "";
  const left = daysBetween(now, deadline);
  return left < 0 ? `Was due ${formatShort(deadline, now)}` : left === 0 ? "Last day" : `${count(left, "day", "days")} left`;
}

/** What the player is working towards, nearest deadline first, then closest to done. */
export function openGoals(): (Milestone | Challenge)[] {
  const { milestones, challenges } = sources.value;
  const goals: (Milestone | Challenge)[] = [
    ...(settings.value.challenges.on ? challenges.filter((challenge) => challengeState(challenge, today.value) === "active") : []),
    ...(settings.value.milestones.on ? milestones.filter((milestone) => !milestone.completedAt) : []),
  ];
  const urgency = (goal: Milestone | Challenge) => (goal.deadline && goal.deadline >= today.value ? daysBetween(today.value, goal.deadline) : 9999);
  return goals.sort((a, b) => urgency(a) - urgency(b) || derived.value.goal(b).share - derived.value.goal(a).share);
}

export function GoalLine({ goal }: { goal: Milestone | Challenge }) {
  const { amount, share } = derived.value.goal(goal);
  const left = timeLeft(goal.deadline, today.value);
  return (
    <button type="button" class="goal-line" onClick={() => void showGoal(isChallenge(goal) ? "challenges" : "milestones", goal.id)}>
      <Icon name={isChallenge(goal) ? "blades" : "peak"} />
      <span class="goal-line-name">{goal.name}</span>
      {left && <span class="tag">{left}</span>}
      <Slits share={share} label={goal.name} />
      <span class="small quiet numbers">{describeAmount(goal.measure, amount, settings.value)}</span>
    </button>
  );
}
