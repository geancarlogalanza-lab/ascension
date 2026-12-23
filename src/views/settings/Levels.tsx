import { useMemo } from "preact/hooks";
import { changingSettings, newId, saveGroup, saveSettings } from "@/data/actions.ts";
import { derived, preview, profile, progress, settings, sources } from "@/data/store.ts";
import { appearanceAt, STAGES } from "@/domain/avatar.ts";
import { DEFAULT_CURVE, DEFAULT_RANKS } from "@/domain/defaults.ts";
import type { LevelCurve, Rank } from "@/domain/types.ts";
import { integer } from "@/domain/words.ts";
import { xpAtLevel } from "@/domain/xp.ts";
import { Icon } from "@/ui/Icon.tsx";
import { SwitchRow, useNumber } from "@/ui/parts.tsx";
import { failed, toast } from "@/ui/toast.tsx";
import { ApplyBar, Group, NumberRow, save, Section, useDraft } from "./controls.tsx";

type RankDraft = { id: string; name: string; level: number | null };
type Draft = { first: number | null; step: number | null; ranks: RankDraft[] };

const MOST = 20;
const toDraft = ({ first, step }: LevelCurve, ranks: Rank[]): Draft => ({ first, step, ranks: ranks.map(({ id, name, level }) => ({ id, name, level })) });

/** What is wrong with each rank, by its id. */
function check(ranks: RankDraft[]): Map<string, string> {
  const problems = new Map<string, string>();
  const levels = new Set<number>();
  for (const { id, name, level } of ranks) {
    if (!name.trim()) problems.set(id, "Give it a name.");
    else if (level === null) problems.set(id, "Choose a level from 2 to 999.");
    else if (levels.has(level)) problems.set(id, "Another rank already starts at this level.");
    if (level !== null) levels.add(level);
  }
  return problems;
}

export function Levels() {
  const { xp, levels, ranks, avatar } = settings.value;
  const start = useMemo(() => toDraft(levels, ranks), [levels, ranks]);
  const { draft, setDraft, dirty } = useDraft("levels", start, "Your new levels and ranks are not saved yet.");

  const problems = check(draft.ranks);
  const curve: LevelCurve | null = draft.first !== null && draft.step !== null ? { first: draft.first, step: draft.step } : null;
  const ready = curve !== null && !problems.size;
  const next = ready ? { levels: curve, ranks: [...draft.ranks].sort((a, b) => a.level! - b.level!).map(({ id, name, level }): Rank => ({ id, name: name.trim(), level: level! })) } : null;
  const after = useMemo(() => (dirty && next ? preview(changingSettings(next)).after : null), [draft, sources.value]);

  const setRank = (id: string, change: Partial<RankDraft>) => setDraft((now) => ({ ...now, ranks: now.ranks.map((one) => (one.id === id ? { ...one, ...change } : one)) }));
  const add = () =>
    setDraft((now) => {
      const highest = Math.max(1, ...now.ranks.map((one) => one.level ?? 1));
      return { ...now, ranks: [...now.ranks, { id: newId(), name: "", level: Math.min(999, highest + 10) }] };
    });
  const apply = () => {
    if (!next) return;
    saveSettings(next).then(() => toast("Levels and ranks saved.", { about: "levels" }), failed);
  };

  if (!xp.on) {
    return (
      <Section title="Levels and ranks">
        <SwitchRow label="XP, levels and ranks" note="Switched off right now. Your levels and ranks are kept." checked={false} onChange={(on) => save(saveGroup("xp", { on }))} />
      </Section>
    );
  }
  const now = { level: progress.value.level, rank: derived.value.rank.name };
  const then = after && { level: after.progress.level, rank: after.rank.name };
  // The avatar's stages are spread over the ranks, so it can change along with them.
  const stage = then && avatar.show !== "off" && profile.value.avatar.stage === null ? appearanceAt(then.level, next!.ranks).stage : null;
  const turns = stage !== null && stage !== appearanceAt(now.level, ranks).stage;
  return (
    <Section title="Levels and ranks" note="Your XP never changes here, only how far it takes you.">
      <Group title="What a level costs">
        <div class="rows">
          <NumberRow label="From level 1 to level 2" unit="XP" value={draft.first} min={10} max={100_000} onChange={(first) => setDraft((old) => ({ ...old, first }))} />
          <NumberRow label="Every level after costs this much more" note="0 makes every level cost the same." unit="XP" value={draft.step} min={0} max={100_000} onChange={(step) => setDraft((old) => ({ ...old, step }))} />
        </div>
        {curve && <CurveTable curve={curve} workout={xp.rules[xp.rules.length - 1]!.workout} />}
      </Group>
      <Group title="Ranks" note="Each one is a gate in the spire, and a title you can wear.">
        <ul class="rank-editor">
          {draft.ranks.map((rank, i) => (
            <RankRow key={rank.id} rank={rank} first={i === 0} problem={problems.get(rank.id)} onChange={(change) => setRank(rank.id, change)} onRemove={() => setDraft((old) => ({ ...old, ranks: old.ranks.filter((one) => one.id !== rank.id) }))} />
          ))}
        </ul>
        {draft.ranks.length < MOST && (
          <button type="button" class="btn btn-stone" onClick={add}>
            <Icon name="plus" />
            Add a rank
          </button>
        )}
      </Group>
      <button type="button" class="btn btn-bare settings-original" onClick={() => setDraft(toDraft(DEFAULT_CURVE, DEFAULT_RANKS))}>
        Fill in the original values
      </button>
      <ApplyBar shown={dirty} blocked={!ready} onSave={apply} onDiscard={() => setDraft(start)}>
        <p class="small">
          {!then
            ? "Fix what is marked first."
            : then.level === now.level && then.rank === now.rank
              ? `You stay at level ${now.level}, ${now.rank}.`
              : `You go from level ${now.level}, ${now.rank}, to level ${then.level}, ${then.rank}.`}
          {turns && ` Your avatar goes to another stage, ${STAGES[stage]!.name}.`}
        </p>
      </ApplyBar>
    </Section>
  );
}

function RankRow({ rank, first, problem, onChange, onRemove }: { rank: RankDraft; first: boolean; problem?: string; onChange: (change: Partial<RankDraft>) => void; onRemove: () => void }) {
  const { input } = useNumber(rank.level, (level) => onChange({ level }), { min: 2, max: 999 });
  const name = rank.name || "new rank";
  return (
    <li>
      <input class="input" type="text" value={rank.name} maxLength={30} placeholder="Name" aria-label={`Name of ${name}`} aria-invalid={problem === "Give it a name."} onInput={(event) => onChange({ name: event.currentTarget.value })} />
      {first ? (
        <span class="quiet">Level 1</span>
      ) : (
        <label class="rank-level">
          <span class="quiet">Level</span>
          <input {...input} class="input numbers" aria-label={`Level of ${name}`} aria-invalid={Boolean(problem) && problem !== "Give it a name."} />
        </label>
      )}
      {first ? (
        <span />
      ) : (
        <button type="button" class="btn btn-bare btn-icon" aria-label={`Remove ${name}`} title="Remove" onClick={onRemove}>
          <Icon name="trash" size={20} />
        </button>
      )}
      {problem && (
        <p class="field-error" role="alert">
          {problem}
        </p>
      )}
    </li>
  );
}

const STOPS = [2, 5, 10, 20, 30, 50, 100];

function CurveTable({ curve, workout }: { curve: LevelCurve; workout: number }) {
  return (
    <div class="table-wrap">
      <table class="data">
        <thead>
          <tr>
            <th scope="col">Level</th>
            <th scope="col">XP in total</th>
            {workout > 0 && <th scope="col">With workouts alone</th>}
          </tr>
        </thead>
        <tbody>
          {STOPS.map((level) => {
            const total = xpAtLevel(level, curve);
            return (
              <tr key={level}>
                <td>{level}</td>
                <td>{integer(total)}</td>
                {workout > 0 && <td>{integer(Math.ceil(total / workout))}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
