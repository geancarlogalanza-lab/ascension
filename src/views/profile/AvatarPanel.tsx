import { signal } from "@preact/signals";
import { useEffect } from "preact/hooks";
import { climb } from "@/app/climb.ts";
import { href } from "@/app/router.ts";
import { engine } from "@/avatar/Avatar.tsx";
import type { MoveName } from "@/avatar/moves.ts";
import { Picture } from "@/avatar/Picture.tsx";
import { beginnings, reached, worn } from "@/avatar/state.ts";
import { saveAvatar } from "@/data/actions.ts";
import { profile, settings } from "@/data/store.ts";
import { appearanceAt, AURA_COLORS, EMOTES, LAST_STAGE, STAGES, STANCE_CHOICES, type Skill } from "@/domain/avatar.ts";
import { count } from "@/domain/words.ts";
import { Arch } from "@/ui/Arch.tsx";
import { Icon } from "@/ui/Icon.tsx";
import { SelectField } from "@/ui/parts.tsx";
import { failed, toast } from "@/ui/toast.tsx";

/** A level in the words of the player's own rules. With XP off a level is ten workouts, see climb.ts. */
const named = (level: number): string => (settings.value.xp.on ? `Level ${level}` : count((level - 1) * 10, "workout", "workouts"));
const opensAt = (stage: number): string => named(beginnings.value[stage]!);

const lookAtIt = () => document.querySelector(".herald-stage")?.scrollIntoView({ block: "nearest", behavior: settings.peek().look.motion === "still" ? "instant" : "smooth" });

/* ------------------------------------------------------------------ the climb, before it happens */

/** The level whose look is being tried on, or null for the player's own. */
const looking = signal<number | null>(null);

function look(level: number | null): void {
  looking.value = level;
  const part = engine.peek();
  if (level === null) part?.restore();
  else part?.preview(appearanceAt(level, settings.peek().ranks));
}

/** The stage on show, which can be further than the player's own. */
const onShow = (): number => (looking.value === null ? worn.value.worn.stage : appearanceAt(looking.value, settings.value.ranks).stage);

/** What it has become, and a slider through everything it will be. */
export function Growth() {
  const part = engine.value;
  useEffect(() => {
    if (part && looking.peek() !== null) look(looking.peek());
  }, [part]);
  useEffect(() => () => look(null), []);
  const { level } = climb.value;
  const top = Math.max(beginnings.value.at(-1)!, level);
  const shown = looking.value ?? level;
  const { name, physique, aura } = STAGES[onShow()]!;
  const kept = looking.value === null && worn.value.worn.stage < reached.value.stage;
  return (
    <section class="growth" aria-label="Evolution" data-ahead={looking.value !== null || undefined}>
      <h2 class="display">{name}</h2>
      <dl>
        <div>
          <dt>Physique</dt>
          <dd>{physique}</dd>
        </div>
        <div>
          <dt>Aura</dt>
          <dd>{aura}</dd>
        </div>
      </dl>
      <div class="growth-slide">
        <span class="growth-marks" aria-hidden="true">
          {beginnings.value.map((from, stage) => (
            <i key={stage} style={{ left: `${((from - 1) / (top - 1)) * 100}%` }} data-lit={from <= shown || undefined} />
          ))}
        </span>
        <input
          type="range"
          min={1}
          max={top}
          value={shown}
          aria-label="See it at another level"
          aria-valuetext={`${named(shown)}, ${name}`}
          style={{ "--share": `${((shown - 1) / (top - 1)) * 100}%` }}
          onInput={(event) => {
            const next = Number(event.currentTarget.value);
            look(next === level ? null : next);
          }}
        />
      </div>
      <p class="small quiet growth-note">
        {looking.value === null ? (
          kept ? "You keep an earlier stage. Slide to see it at another level." : "Slide to see it at another level."
        ) : (
          <>
            {settings.value.xp.on ? `This is level ${shown}.` : `This is after ${named(shown)}.`}{" "}
            <button type="button" class="link" onClick={() => look(null)}>
              Back to mine
            </button>
          </>
        )}
      </p>
    </section>
  );
}

/* ------------------------------------------------------------------ what it can do */

const CLOSE = { tall: 252, below: 14, across: 0.5, flip: false };

function MoveList({ moves, class: name, fire }: { moves: Skill[]; class: string; fire: number }) {
  const { stage } = reached.value;
  const mine = worn.value.worn;
  // Whoever looks ahead can try what comes with it.
  const allowed = Math.max(stage, onShow());
  return (
    <ul class={name}>
      {moves.map((move) => {
        const locked = move.stage > stage;
        const open = move.stage <= allowed;
        return (
          <li key={move.id} data-locked={locked || undefined}>
            <button
              type="button"
              disabled={!open}
              onClick={() => {
                lookAtIt();
                engine.peek()?.perform(move.id);
              }}
            >
              <span class="move-picture">
                <Picture {...mine} move={move.id as MoveName} locked={locked} fire={fire} view={CLOSE} />
              </span>
              <span>{move.name}</span>
              {locked && (
                <span class="small quiet">
                  {!open && <Icon name="lock" size={14} />}
                  {open ? "Try it" : opensAt(move.stage)}
                </span>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export function Moves() {
  const { stage } = reached.value;
  const { stance, color, emote } = worn.value;
  const open = (skill: Skill) => skill.stage <= stage;
  return (
    <section class="moves" aria-labelledby="moves">
      <h2 class="display" id="moves">
        Signature moves
      </h2>
      <MoveList class="moves-list moves-signature" moves={EMOTES.filter((move) => move.signature)} fire={0.92} />
      <MoveList class="moves-list" moves={EMOTES.filter((move) => !move.signature)} fire={0.62} />
      <div class="moves-choices">
        <fieldset class="field">
          <legend class="field-label">How it stands</legend>
          <div class="choices">
            {STANCE_CHOICES.map((one) => (
              <label key={one.id} class="choice" data-locked={!open(one) || undefined}>
                <input type="radio" name="stance" checked={one.id === stance} disabled={!open(one)} onChange={() => void saveAvatar({ stance: one.id }).catch(failed)} />
                {one.name}
                {!open(one) && <span class="small">{opensAt(one.stage)}</span>}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset class="field">
          <legend class="field-label">Color of its aura</legend>
          <div class="choices">
            {AURA_COLORS.map(({ id, name }) => (
              <label key={id} class="choice">
                <input type="radio" name="color" checked={id === color} onChange={() => void saveAvatar({ color: id }).catch(failed)} />
                {name}
              </label>
            ))}
          </div>
        </fieldset>
        <SelectField
          label="When you tap it"
          value={emote ?? ""}
          options={[{ value: "", label: "Something different every time" }, ...EMOTES.filter(open).map(({ id, name }) => ({ value: id, label: name }))]}
          onChange={(value) => void saveAvatar({ emote: value || null }).catch(failed)}
        />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ what it becomes */

/** The scarf of the last stage reaches far to one side. */
const full = (stage: number) => ({ tall: 262, below: 26, across: stage === LAST_STAGE ? 0.58 : 0.5, flip: false });
/** Behind a comma the first letter is a small one, and names keep theirs. */
const lower = (text: string) => text[0]!.toLowerCase() + text.slice(1);

export function Stages() {
  const { stage: newest, growth } = reached.value;
  const { stage: now } = worn.value.worn;
  const shown = looking.value === null ? null : onShow();

  const wear = (stage: number) => {
    look(null);
    lookAtIt();
    const before = profile.peek().avatar.stage;
    const next = stage === newest ? null : stage;
    if (stage === now) return;
    saveAvatar({ stage: next }).then(
      () => toast(next === null ? "It wears your newest stage, and grows with every level." : `It goes back to ${STAGES[stage]!.name}.`, { about: "stage", action: { label: "Undo", run: () => void saveAvatar({ stage: before }).catch(failed) } }),
      failed,
    );
  };
  return (
    <section class="stages" aria-labelledby="stages">
      <div class="section-head">
        <h2 class="display" id="stages">
          Evolution
        </h2>
        <a class="link" href={href("settings", "avatar")}>
          Avatar settings
        </a>
      </div>
      <p class="quiet small stages-note">Every level makes it a little stronger, and each stage brings a new outfit and a new aura. Wear any stage you have reached, or press a locked one to see it.</p>
      <ol class="stages-list">
        {STAGES.map(({ name, physique, aura }, stage) => {
          const locked = stage > newest;
          return (
            <li key={name} data-state={locked ? "locked" : stage === now ? "now" : "reached"} data-shown={shown === stage || undefined}>
              <button
                type="button"
                aria-pressed={locked ? shown === stage : stage === now}
                aria-label={locked ? `${name}, ${opensAt(stage)}. See it` : stage === now ? `${name}, wearing it` : `Wear ${name}`}
                onClick={() => {
                  if (!locked) return wear(stage);
                  lookAtIt();
                  look(shown === stage ? null : beginnings.peek()[stage]!);
                }}
              >
                <span class="stage-gate">
                  <Arch />
                  <Picture stage={stage} growth={stage === newest ? growth : 0} locked={locked} view={full(stage)} />
                </span>
                <span class="stage-name">{name}</span>
                <span class="small quiet stage-words">
                  {physique}, {lower(aura)}
                </span>
                <span class="small stage-state">
                  {locked && <Icon name="lock" size={14} />}
                  {locked ? opensAt(stage) : stage === now ? "Wearing" : "Wear"}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
