import { derived, exercises, settings, sources, today } from "@/data/store.ts";
import { challengeState, type ChallengeState } from "@/domain/measure.ts";
import { dayIn, daysBetween, formatDate, formatRange, formatShort } from "@/domain/time.ts";
import type { Challenge } from "@/domain/types.ts";
import { describeAmount, describeGoal } from "@/domain/words.ts";
import { Arch } from "@/ui/Arch.tsx";
import { Icon } from "@/ui/Icon.tsx";
import { Empty, PageHead, Slits, Xp } from "@/ui/parts.tsx";
import { openGoalEditor } from "@/views/goals/GoalEditor.tsx";
import { openGoal } from "@/views/goals/GoalSheet.tsx";
import "@/views/goals/goals.css";

const GROUPS: { name: string; states: ChallengeState[] }[] = [
  { name: "Active", states: ["active"] },
  { name: "Starting later", states: ["upcoming"] },
  { name: "Completed", states: ["completed"] },
  { name: "Ended", states: ["missed", "ended"] },
];

export default function Challenges() {
  const all = sources.value.challenges.map((challenge) => ({ challenge, state: challengeState(challenge, today.value) }));
  const create = (
    <button type="button" class={`btn ${all.length ? "btn-stone" : "btn-lit"}`} onClick={() => openGoalEditor("challenges")}>
      <Icon name="plus" />
      New challenge
    </button>
  );
  return (
    <div class="page">
      <PageHead title="Challenges" note="Trials you set for yourself, with your own rules. There are no daily quests here." avatar="companion">
        {all.length > 0 && create}
      </PageHead>
      {!all.length && (
        <Empty icon="blades" title="No challenges yet" action={create}>
          Pick something to do, and a stretch of time if you like. Skipping this page altogether is fine too.
        </Empty>
      )}
      {GROUPS.map(({ name, states }) => {
        const list = all.filter(({ state }) => states.includes(state)).sort((a, b) => order(b.challenge) - order(a.challenge));
        if (!list.length) return null;
        return (
          <section key={name} class="trials" aria-label={name}>
            <h2 class="display">{name}</h2>
            <ul>
              {list.map(({ challenge, state }) => (
                <Trial key={challenge.id} challenge={challenge} state={state} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

const order = (challenge: Challenge) => Date.parse(challenge.completedAt ?? challenge.endedAt ?? challenge.createdAt);

function Trial({ challenge, state }: { challenge: Challenge; state: ChallengeState }) {
  const { amount, target, share, reached } = derived.value.goal(challenge);
  const now = today.value;
  const left = challenge.deadline ? daysBetween(now, challenge.deadline) : null;
  const waiting = challenge.completion === "player" && reached && state === "active";
  const when =
    state === "completed"
      ? `Completed ${formatDate(dayIn(challenge.completedAt!, settings.value.timeZone))}`
      : state === "missed"
        ? `Ended ${formatShort(challenge.deadline!, now)}`
        : state === "ended"
          ? "Ended by you"
          : challenge.deadline
            ? formatRange(challenge.startsOn, challenge.deadline, now)
            : `${state === "upcoming" ? "Starts" : "Since"} ${formatShort(challenge.startsOn, now)}`;
  return (
    <li>
      <button type="button" class="trial panel" data-state={state} onClick={() => openGoal("challenges", challenge.id)}>
        <Arch state={state === "completed" ? "lit" : "dark"}>
          {state === "completed" ? (
            <Icon name="check" size={24} />
          ) : state === "active" && left !== null ? (
            <span class="trial-days">
              <b class="display">{left}</b>
              <small>{left === 1 ? "day left" : left === 0 ? "last day" : "days left"}</small>
            </span>
          ) : (
            <Icon name={state === "upcoming" ? "calendar" : "blades"} size={24} />
          )}
        </Arch>
        <span class="trial-text">
          <span class="trial-name">{challenge.name}</span>
          <span class="quiet">{describeGoal(challenge, exercises.value, settings.value)}</span>
          <Slits share={state === "completed" ? 1 : share} label={challenge.name} />
          <span class="step-facts small quiet numbers">
            <span>{waiting ? "Target reached. Complete it when you are ready." : describeAmount(challenge.measure, state === "completed" ? Math.min(amount, target) : amount, settings.value)}</span>
            <span>{when}</span>
          </span>
        </span>
        {settings.value.xp.on && <Xp amount={challenge.xp} />}
      </button>
    </li>
  );
}
