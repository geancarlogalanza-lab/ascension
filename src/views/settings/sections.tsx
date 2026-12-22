import { computed } from "@preact/signals";
import { useId } from "preact/hooks";
import { autoReason, LIGHTS, STONES } from "@/app/look.ts";
import { planRecovery, showLapses } from "@/app/open.ts";
import { href } from "@/app/router.ts";
import { saveGroup, saveInactivity, saveSettings } from "@/data/actions.ts";
import { inactivity, settings } from "@/data/store.ts";
import { HOME_ZONE } from "@/domain/time.ts";
import type { InactivityRule, Settings } from "@/domain/types.ts";
import { describeRule } from "@/domain/vigil.ts";
import { describeStreakRule } from "@/domain/words.ts";
import { rehearse } from "@/rewards/rehearse.ts";
import { play, SOUNDS } from "@/rewards/sound.ts";
import { Icon } from "@/ui/Icon.tsx";
import { Choices, Field, SelectField, SwitchRow } from "@/ui/parts.tsx";
import { openAchievementEditor } from "@/views/achievements/AchievementEditor.tsx";
import { Group, save, SavedNumberRow, Section, StepperRow } from "./controls.tsx";

const change = (next: Partial<Settings>) => save(saveSettings(next));
const rule = computed(() => settings.value.inactivity[settings.value.inactivity.length - 1]!);
const changeRule = (next: Partial<InactivityRule>) => save(saveInactivity(next));

/* ------------------------------------------------------------------ in play */

export function InPlay() {
  const now = settings.value;
  return (
    <Section title="In play" note="Switch a part off and it leaves the app. What it knows is kept, and your workout history never changes.">
      <div class="rows">
        <SwitchRow label="XP, levels and ranks" note="Without them, every window in the spire is simply a workout." checked={now.xp.on} onChange={(on) => save(saveGroup("xp", { on }))} />
        <SwitchRow label="Achievements" note="Relics for things you have done." checked={now.achievements.on} onChange={(on) => save(saveGroup("achievements", { on }))} />
        <SwitchRow label="Milestones" note="Points on your way that you set yourself." checked={now.milestones.on} onChange={(on) => save(saveGroup("milestones", { on }))} />
        <SwitchRow label="Challenges" note="Your own challenges, with a start and an optional deadline." checked={now.challenges.on} onChange={(on) => save(saveGroup("challenges", { on }))} />
        <SwitchRow label="Streaks" note="How long you have kept going, days off included." checked={now.streak.on} onChange={(on) => save(saveGroup("streak", { on }))} />
        <SwitchRow label="Inactivity penalty" note="A price for several days in a row without a workout or a recovery day." checked={rule.value.on} onChange={(on) => changeRule({ on })} />
        <SwitchRow label="Avatar" note="Your figure on the way up. It changes as your level does." checked={now.avatar.show !== "off"} onChange={(on) => save(saveGroup("avatar", { show: on ? "everywhere" : "off" }))} />
        <SwitchRow label="Sound" note="Short sounds for XP, levels and achievements." checked={now.sound.on} onChange={(on) => save(saveGroup("sound", { on }))} />
      </div>
    </Section>
  );
}

/* ------------------------------------------------------------------ achievements */

const ANNOUNCE = {
  card: "The relic is handed to you on the whole screen. One tap moves on.",
  notice: "One line at the bottom of the screen.",
  none: "It is unlocked quietly. You find it in your collection.",
};

export function Announcements() {
  const { achievements } = settings.value;
  const set = (next: Partial<Settings["achievements"]>) => save(saveGroup("achievements", next));
  return (
    <Section title="Achievements">
      <div class="rows">
        <SwitchRow label="Achievements" note="Off hides them. What you unlocked stays unlocked." checked={achievements.on} onChange={(on) => set({ on })} />
        <SwitchRow label="Show locked ones" note="See what is still out there, and how far along you are." checked={!achievements.hideLocked} disabled={!achievements.on} onChange={(shown) => set({ hideLocked: !shown })} />
      </div>
      {achievements.on && (
        <Group title="When you unlock one" note={ANNOUNCE[achievements.announce]}>
          <Choices
            hideLabel
            label="When you unlock one"
            value={achievements.announce}
            options={[
              { value: "card", label: "Full reward" },
              { value: "notice", label: "Short notice" },
              { value: "none", label: "Nothing" },
            ]}
            onChange={(announce) => set({ announce })}
          />
        </Group>
      )}
      {achievements.on && (
        <Group title="Your own" note="Make one with your own name, relic, rarity and condition.">
          <button type="button" class="btn btn-stone" onClick={() => openAchievementEditor()}>
            <Icon name="plus" />
            Create an achievement
          </button>
        </Group>
      )}
    </Section>
  );
}

/* ------------------------------------------------------------------ streaks */

export function Streaks() {
  const { streak } = settings.value;
  const set = (next: Partial<Settings["streak"]>) => save(saveGroup("streak", next));
  return (
    <Section title="Streaks" note="A look back at what you recorded, never a schedule. Streaks have nothing to do with the inactivity penalty, unless you let the penalty reset them.">
      <SwitchRow label="Count streaks" checked={streak.on} onChange={(on) => set({ on })} />
      {streak.on && (
        <>
          <Group title="What keeps one going" note={describeStreakRule(settings.value)}>
            <Choices
              hideLabel
              label="What keeps one going"
              value={streak.mode}
              options={[
                { value: "days", label: "Not too many days off" },
                { value: "weeks", label: "Enough days every week" },
              ]}
              onChange={(mode) => set({ mode })}
            />
            {streak.mode === "days" ? (
              <StepperRow label="Days off in a row it survives" value={streak.gap} min={1} max={60} onChange={(gap) => set({ gap })} />
            ) : (
              <StepperRow label="Training days a week" value={streak.perWeek} min={1} max={7} onChange={(perWeek) => set({ perWeek })} />
            )}
            <SwitchRow label="Recovery days add to it" note="Either way, a recovery day never breaks a streak." checked={streak.recoveryCounts} onChange={(recoveryCounts) => set({ recoveryCounts })} />
          </Group>
          <p class="quiet small">
            A change here counts your whole history again.{" "}
            <a class="link" href={href("stats", "streaks")}>
              See your streaks
            </a>
          </p>
        </>
      )}
    </Section>
  );
}

/* ------------------------------------------------------------------ inactivity */

export function Inactivity() {
  const now = rule.value;
  const { xp, streak } = settings.value;
  const past = inactivity.value.lapses.length;
  return (
    <Section
      title="Inactivity penalty"
      note={
        <>
          Optional. If you are sick, hurt or worn out, mark a recovery day instead of training. It is never counted.{" "}
          <button type="button" class="link" onClick={() => void planRecovery()}>
            Mark recovery days
          </button>
        </>
      }
    >
      <SwitchRow label="Use the penalty" checked={now.on} onChange={(on) => changeRule({ on })} />
      {now.on && (
        <>
          <StepperRow label="Inactive days in a row before it starts" note="Whole calendar days without a workout or a recovery day." value={now.threshold} min={2} max={60} onChange={(threshold) => changeRule({ threshold })} />
          <Group title="What it does" note="Choose any of these, or none.">
            <div class="rows">
              <div class="nested">
                <SwitchRow
                  label="Take XP"
                  note={xp.on ? "Only from the progress inside your level. It can never take a level away." : "XP is switched off, so this does nothing right now."}
                  checked={now.xp.on}
                  onChange={(on) => changeRule({ xp: { ...now.xp, on } })}
                />
                {now.xp.on && (
                  <div class="nested-rows">
                    <SavedNumberRow label="When it starts" unit="XP" value={now.xp.amount} min={0} max={5000} onSave={(amount) => changeRule({ xp: { ...now.xp, amount } })} />
                    <SavedNumberRow label="For each inactive day after that" unit="XP" value={now.xp.perExtraDay} min={0} max={5000} onSave={(perExtraDay) => changeRule({ xp: { ...now.xp, perExtraDay } })} />
                  </div>
                )}
              </div>
              <div class="nested">
                <SwitchRow
                  label="Freeze progress for a while"
                  note={xp.on ? "New XP is held back, then all of it is released." : "XP is switched off, so this does nothing right now."}
                  checked={now.freeze.on}
                  onChange={(on) => changeRule({ freeze: { ...now.freeze, on } })}
                />
                {now.freeze.on && (
                  <div class="nested-rows">
                    <StepperRow label="Training days until it lifts" value={now.freeze.days} min={1} max={14} onChange={(days) => changeRule({ freeze: { ...now.freeze, days } })} />
                  </div>
                )}
              </div>
              <SwitchRow
                label="Reset the current streak"
                note={streak.on ? "Your longest streak and every past one stay." : "Streaks are switched off, so this does nothing right now."}
                checked={now.streak.on}
                onChange={(on) => changeRule({ streak: { on } })}
              />
              <SwitchRow label="Dim the spire" note="Its light goes gray until your next workout. Nothing is lost." checked={now.dormant.on} onChange={(on) => changeRule({ dormant: { on } })} />
            </div>
          </Group>
          <Group title="So right now">
            <ol class="settings-rule">
              {describeRule(now, settings.value).map(({ days, what }) => (
                <li key={days}>
                  <b>{days}</b>
                  <span>{what}</span>
                </li>
              ))}
            </ol>
          </Group>
        </>
      )}
      <p class="quiet small">
        Changes count from today. Days that already passed keep the rule they were judged by.{" "}
        {past > 0 && (
          <button type="button" class="link" onClick={() => void showLapses()}>
            See every penalty and why
          </button>
        )}
      </p>
    </Section>
  );
}

/* ------------------------------------------------------------------ recovery days */

export function Recovery() {
  const { streak } = settings.value;
  const { recovery, on } = rule.value;
  return (
    <Section title="Recovery days" note="A day you mark yourself, today, ahead of time or long after. It is never an inactive day.">
      <Group
        title="In the inactivity count"
        note={`${recovery === "pause" ? "It is skipped. The count goes on after it, where it was." : "It starts the count again from zero."}${on ? "" : " The penalty is switched off, so nothing is counted right now."}`}
      >
        <Choices
          hideLabel
          label="In the inactivity count"
          value={recovery}
          options={[
            { value: "pause", label: "Pauses the count" },
            { value: "restart", label: "Restarts the count" },
          ]}
          onChange={(next) => changeRule({ recovery: next })}
        />
      </Group>
      <Group title="In a streak" note={streak.recoveryCounts ? "It keeps the streak alive and adds one to it." : "It keeps the streak alive and adds nothing to it."}>
        <Choices
          hideLabel
          label="In a streak"
          value={streak.recoveryCounts ? "adds" : "protects"}
          options={[
            { value: "protects", label: "Only protects it" },
            { value: "adds", label: "Adds to it too" },
          ]}
          onChange={(next) => save(saveGroup("streak", { recoveryCounts: next === "adds" }))}
        />
      </Group>
      <button type="button" class="btn btn-stone" onClick={() => void planRecovery()}>
        <Icon name="moon" />
        Mark recovery days
      </button>
    </Section>
  );
}

/* ------------------------------------------------------------------ the avatar */

const SHOWN = {
  everywhere: "At the top of every main page.",
  main: "On the dashboard, on your profile and when you reach a new level.",
  off: "Nowhere. Your level and everything it opened stay as they are.",
};
const EFFECTS = {
  auto: "Starts with everything, and takes some away if your device gets slow.",
  full: "The whole aura, always.",
  light: "The same figure with a simpler aura and no sparks. Easier on older phones and on the battery.",
};

export function AvatarSettings() {
  const { avatar } = settings.value;
  const set = (next: Partial<Settings["avatar"]>) => save(saveGroup("avatar", next));
  return (
    <Section title="Avatar" note="It shows how far you have climbed. A new rank brings a new form, and you can always wear an earlier one.">
      <Group title="Where it stands" note={SHOWN[avatar.show]}>
        <Choices
          hideLabel
          label="Where it stands"
          value={avatar.show}
          options={[
            { value: "everywhere", label: "Every main page" },
            { value: "main", label: "Dashboard and profile" },
            { value: "off", label: "Off" },
          ]}
          onChange={(show) => set({ show })}
        />
      </Group>
      {avatar.show !== "off" && (
        <>
          <Group title="Effects" note={EFFECTS[avatar.effects]}>
            <Choices
              hideLabel
              label="Effects"
              value={avatar.effects}
              options={[
                { value: "auto", label: "Automatic" },
                { value: "full", label: "Full" },
                { value: "light", label: "Light" },
              ]}
              onChange={(effects) => set({ effects })}
            />
          </Group>
          <p class="quiet small">
            It moves less, or not at all, with the motion setting under{" "}
            <a class="link" href={href("settings", "look")}>
              Look and motion
            </a>
            .
          </p>
          <a class="btn btn-stone" href={href("profile")}>
            <Icon name="hood" />
            Choose its form and moves
          </a>
        </>
      )}
    </Section>
  );
}

/* ------------------------------------------------------------------ look and motion */

const MOTION = {
  auto: "Your device decides.",
  full: "Everything moves, sparks included.",
  calm: "Fades only. Nothing travels across the screen.",
  still: "No movement at all.",
};

export function Look() {
  const { look } = settings.value;
  const set = (next: Partial<Settings["look"]>) => save(saveGroup("look", next));
  const names = [useId(), useId()];
  return (
    <Section title="Look and motion">
      <Group title="Light" note="The color of everything you have earned.">
        <div class="swatches">
          {LIGHTS.map(({ id, name }) => (
            <label key={id} class="swatch" data-light={id}>
              <input type="radio" name={names[0]} checked={look.light === id} onChange={() => set({ light: id })} />
              <i class="swatch-light" />
              {name}
            </label>
          ))}
        </div>
      </Group>
      <Group title="Stone" note="The color of everything else. Void is fully black, which saves battery on some phones.">
        <div class="swatches">
          {STONES.map(({ id, name }) => (
            <label key={id} class="swatch" data-stone={id}>
              <input type="radio" name={names[1]} checked={look.stone === id} onChange={() => set({ stone: id })} />
              <i class="swatch-stone" />
              {name}
            </label>
          ))}
        </div>
      </Group>
      <Group title="Motion" note={look.motion === "auto" ? autoReason.value : MOTION[look.motion]}>
        <Choices
          hideLabel
          label="Motion"
          value={look.motion}
          options={[
            { value: "auto", label: "Automatic" },
            { value: "full", label: "Full" },
            { value: "calm", label: "Calm" },
            { value: "still", label: "Still" },
          ]}
          onChange={(motion) => set({ motion })}
        />
      </Group>
      <button type="button" class="btn btn-stone" onClick={rehearse}>
        <Icon name="spire" />
        Show me a level-up
      </button>
    </Section>
  );
}

/* ------------------------------------------------------------------ sound */

export function Sound() {
  const { sound } = settings.value;
  const set = (next: Partial<Settings["sound"]>) => save(saveGroup("sound", next));
  return (
    <Section title="Sound" note="Off unless you want it. Only rewards make a sound, never buttons.">
      <SwitchRow label="Play sounds" checked={sound.on} onChange={(on) => set({ on })} />
      {sound.on && (
        <>
          <Field label="Volume">
            {(id) => <input id={id} type="range" min={0.1} max={1} step={0.1} value={sound.volume} onChange={(event) => set({ volume: Number(event.currentTarget.value) })} />}
          </Field>
          <Group title="Listen">
            <div class="choices">
              {SOUNDS.map(({ id, name }) => (
                <button key={id} type="button" class="btn btn-stone btn-small" onClick={() => play(id)}>
                  <Icon name="sound" size={20} />
                  {name}
                </button>
              ))}
            </div>
          </Group>
        </>
      )}
    </Section>
  );
}

/* ------------------------------------------------------------------ units and dates */

const zones = (): string[] => {
  const all = "supportedValuesOf" in Intl ? Intl.supportedValuesOf("timeZone") : [];
  return [HOME_ZONE, ...all.filter((zone) => zone !== HOME_ZONE)];
};

export function Units() {
  const { unit, weekStart, timeZone } = settings.value;
  const list = zones();
  return (
    <Section title="Units and dates">
      <Group title="Weight" note="For new sets and for charts. Sets you already logged keep the unit you wrote them in.">
        <Choices
          hideLabel
          label="Weight"
          value={unit}
          options={[
            { value: "kg", label: "Kilograms" },
            { value: "lb", label: "Pounds" },
          ]}
          onChange={(next) => change({ unit: next })}
        />
      </Group>
      <Group title="Weeks start on">
        <Choices
          hideLabel
          label="Weeks start on"
          value={weekStart}
          options={[
            { value: 1, label: "Monday" },
            { value: 0, label: "Sunday" },
          ]}
          onChange={(next) => change({ weekStart: next })}
        />
      </Group>
      <SelectField
        label="Time zone"
        hint="Decides when a day ends. It follows this setting and not your device, so traveling does not move your days. Workouts keep the date you gave them."
        value={timeZone}
        options={(list.includes(timeZone) ? list : [timeZone, ...list]).map((zone) => ({ value: zone, label: zone.replaceAll("_", " ") }))}
        onChange={(next) => change({ timeZone: next })}
      />
    </Section>
  );
}
