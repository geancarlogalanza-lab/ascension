import { useEffect, useState } from "preact/hooks";
import { href } from "@/app/router.ts";
import { engine } from "@/avatar/Avatar.tsx";
import type { MoveName } from "@/avatar/moves.ts";
import { Picture } from "@/avatar/Picture.tsx";
import { beginnings, reached, worn } from "@/avatar/state.ts";
import { saveAvatar } from "@/data/actions.ts";
import { profile, settings } from "@/data/store.ts";
import { EMOTES, FORM_NAMES, STANCE_CHOICES, type Skill } from "@/domain/avatar.ts";
import { count } from "@/domain/words.ts";
import { Arch } from "@/ui/Arch.tsx";
import { Icon } from "@/ui/Icon.tsx";
import { SelectField } from "@/ui/parts.tsx";
import { failed, toast } from "@/ui/toast.tsx";

/** Where something opens, in the words of the level that opens it. */
function opensAt(form: number): string {
  const level = beginnings.value[form]!;
  // With XP off a level is ten workouts, see climb.ts.
  return settings.value.xp.on ? `Level ${level}` : count((level - 1) * 10, "workout", "workouts");
}

const lookAtIt = () => document.querySelector(".herald-stage")?.scrollIntoView({ block: "nearest", behavior: settings.peek().look.motion === "still" ? "instant" : "smooth" });

/* ------------------------------------------------------------------ what it can do */

/** The later forms trail four tails to the left and carry a crown, so they need more room. */
const closeUp = (form: number) => ({ tall: [226, 226, 226, 226, 232, 252, 274][form]!, below: 12, across: form > 3 ? 0.6 : 0.5, flip: false });

export function Moves() {
  const { form } = reached.value;
  const { stance, emote } = worn.value;
  const look = worn.value.worn;
  const open = (skill: Skill) => skill.form <= form;
  return (
    <section class="moves" aria-labelledby="moves">
      <h2 class="display" id="moves">
        Moves
      </h2>
      <ul class="moves-list">
        {EMOTES.map((move) => (
          <li key={move.id} data-locked={!open(move) || undefined}>
            <button
              type="button"
              disabled={!open(move)}
              onClick={() => {
                lookAtIt();
                engine.peek()?.perform(move.id);
              }}
            >
              <span class="move-picture">
                <Picture {...look} move={move.id as MoveName} locked={!open(move)} view={closeUp(look.form)} />
              </span>
              <span>{move.name}</span>
              {!open(move) && (
                <span class="small quiet">
                  <Icon name="lock" size={14} />
                  {opensAt(move.form)}
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      <div class="moves-choices">
        <fieldset class="field">
          <legend class="field-label">How it stands</legend>
          <div class="choices">
            {STANCE_CHOICES.map((one) => (
              <label key={one.id} class="choice" data-locked={!open(one) || undefined}>
                <input type="radio" name="stance" checked={one.id === stance} disabled={!open(one)} onChange={() => void saveAvatar({ stance: one.id }).catch(failed)} />
                {one.name}
                {!open(one) && <span class="small">{opensAt(one.form)}</span>}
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

/* ------------------------------------------------------------------ what it can look like */

const full = (form: number) => ({ tall: 284, below: 24, across: form > 4 ? 0.62 : 0.56, flip: false });
/** Seconds. A preview goes away by itself, so nobody mistakes it for their own. */
const PREVIEW = 9;

export function Forms() {
  const { form: newest, growth } = reached.value;
  const { form: now } = worn.value.worn;
  const [shown, setShown] = useState<number | null>(null);
  useEffect(() => {
    if (shown === null) return;
    engine.peek()?.preview(shown);
    const close = toast(`The ${FORM_NAMES[shown]!.toLowerCase()}, for a moment. ${settings.peek().xp.on ? `It opens at level ${beginnings.peek()[shown]}.` : `It opens after ${opensAt(shown)}.`}`, { about: "form", seconds: PREVIEW });
    const timer = setTimeout(() => setShown(null), PREVIEW * 1000);
    return () => {
      clearTimeout(timer);
      close();
      engine.peek()?.restore();
    };
  }, [shown]);

  const wear = (form: number) => {
    setShown(null);
    lookAtIt();
    const before = profile.peek().avatar.form;
    const next = form === newest ? null : form;
    if (form === now) return;
    saveAvatar({ form: next }).then(
      () => toast(next === null ? "You wear your newest form, and it keeps growing with you." : `You wear the ${FORM_NAMES[form]!.toLowerCase()} again.`, { about: "form", action: { label: "Undo", run: () => void saveAvatar({ form: before }).catch(failed) } }),
      failed,
    );
  };
  return (
    <section class="forms" aria-labelledby="forms">
      <div class="section-head">
        <h2 class="display" id="forms">
          Forms
        </h2>
        <a class="link" href={href("settings", "avatar")}>
          Avatar settings
        </a>
      </div>
      <p class="quiet small forms-note">Your level opens them. Wear the newest one or any before it, and press a locked one to see what is coming.</p>
      <ol class="forms-list">
        {FORM_NAMES.map((name, form) => {
          const locked = form > newest;
          const state = locked ? "locked" : form === now ? "now" : "reached";
          return (
            <li key={name} data-state={state} data-shown={shown === form || undefined}>
              <button
                type="button"
                aria-pressed={locked ? shown === form : form === now}
                aria-label={locked ? `${name}, ${opensAt(form)}. Show it for a moment` : form === now ? `${name}, wearing it` : `Wear the ${name.toLowerCase()}`}
                onClick={() => {
                  if (!locked) return wear(form);
                  lookAtIt();
                  setShown(shown === form ? null : form);
                }}
              >
                <span class="form-gate">
                  <Arch />
                  <Picture form={form} growth={form === newest ? growth : 0} locked={locked} aura={!locked} view={full(form)} />
                </span>
                <span class="form-name">{name}</span>
                <span class="small quiet">
                  {locked && <Icon name="lock" size={14} />}
                  {locked ? opensAt(form) : form === now ? "Wearing" : "Wear"}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
