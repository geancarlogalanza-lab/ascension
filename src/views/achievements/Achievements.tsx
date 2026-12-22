import { signal } from "@preact/signals";
import { showRelic } from "@/app/open.ts";
import { achievements, derived, settings, sources, today } from "@/data/store.ts";
import { formatShort } from "@/domain/time.ts";
import type { Achievement, AchievementGroup, Unlock } from "@/domain/types.ts";
import { describeAmount } from "@/domain/words.ts";
import { Icon } from "@/ui/Icon.tsx";
import { RARITY_NAMES } from "@/ui/metal.ts";
import { Niche } from "@/ui/Niche.tsx";
import { Empty, PageHead } from "@/ui/parts.tsx";
import { openAchievementEditor } from "./AchievementEditor.tsx";
import "./achievements.css";

const GROUPS: { id: AchievementGroup; name: string }[] = [
  { id: "own", name: "Your own" },
  { id: "workouts", name: "Workouts" },
  { id: "consistency", name: "Consistency" },
  { id: "growth", name: "Growth" },
];

type Show = "all" | "unlocked" | "locked";
const show = signal<Show>("all");

export default function Achievements() {
  const all = achievements.value;
  const unlocks = new Map(sources.value.unlocks.map((unlock) => [unlock.id, unlock]));
  const unlocked = all.filter((one) => unlocks.has(one.id)).length;
  const { hideLocked } = settings.value.achievements;
  const view: Show = hideLocked ? "unlocked" : show.value;
  const visible = all.filter((one) => view === "all" || unlocks.has(one.id) === (view === "unlocked"));

  return (
    <div class="page">
      <PageHead title="Achievements" note={`${unlocked} of ${all.length} unlocked`} avatar="companion">
        <button type="button" class="btn btn-stone" onClick={() => openAchievementEditor()}>
          <Icon name="plus" />
          Create your own
        </button>
      </PageHead>
      {!hideLocked && (
        <div class="choices relic-filter" role="group" aria-label="Show">
          {(
            [
              ["all", "All"],
              ["unlocked", "Unlocked"],
              ["locked", "Locked"],
            ] as const
          ).map(([id, name]) => (
            <button key={id} type="button" class="choice" aria-pressed={view === id} onClick={() => (show.value = id)}>
              {name}
            </button>
          ))}
        </div>
      )}
      {GROUPS.map((group) => {
        const list = visible.filter((one) => one.group === group.id);
        if (!list.length) return null;
        return (
          <section key={group.id} class="gallery" aria-labelledby={`group-${group.id}`}>
            <h2 class="display" id={`group-${group.id}`}>
              {group.name}
            </h2>
            <ul>
              {list.map((one) => (
                <Alcove key={one.id} achievement={one} unlock={unlocks.get(one.id)} />
              ))}
            </ul>
          </section>
        );
      })}
      {!visible.length && (
        <Empty icon="relic" title={view === "locked" ? "Every alcove is filled" : "Nothing unlocked yet"}>
          {view === "locked" ? "You have unlocked all of them. Create your own if you want more to reach for." : "The first one is a single workout away."}
        </Empty>
      )}
    </div>
  );
}

function Alcove({ achievement, unlock }: { achievement: Achievement; unlock: Unlock | undefined }) {
  const state = unlock ? null : derived.value.achievement(achievement);
  return (
    <li>
      <button type="button" class="alcove" data-locked={!unlock || undefined} onClick={() => void showRelic(achievement.id)}>
        <Niche glyph={achievement.glyph} rarity={achievement.rarity} unlocked={Boolean(unlock)} />
        <span class="alcove-name">{achievement.name}</span>
        <span class="alcove-note">
          <span class="sr">{RARITY_NAMES[achievement.rarity]}, </span>
          {unlock ? formatShort(unlock.day, today.value) : state && achievement.measure ? describeAmount(achievement.measure, state.amount, settings.value) : "You decide when"}
        </span>
      </button>
    </li>
  );
}
