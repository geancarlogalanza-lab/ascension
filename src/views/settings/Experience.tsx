import { useMemo, useState } from "preact/hooks";
import { changingXp, saveGroup, saveXp } from "@/data/actions.ts";
import { preview, settings, sources } from "@/data/store.ts";
import { DEFAULT_XP } from "@/domain/defaults.ts";
import { RARITIES, type Rarity, type XpValues } from "@/domain/types.ts";
import { LIMITS } from "@/domain/validate.ts";
import { consequences } from "@/ui/consequences.tsx";
import { RARITY_NAMES } from "@/ui/metal.ts";
import { Choices, SwitchRow } from "@/ui/parts.tsx";
import { failed, toast } from "@/ui/toast.tsx";
import { ApplyBar, Group, NumberRow, save, Section, StepperRow, useDraft } from "./controls.tsx";

type Draft = { workout: number | null; record: number | null; perDay: number; milestone: number | null; challenge: number | null } & Record<Rarity, number | null>;
type Amount = Exclude<keyof Draft, "perDay">;

const toDraft = ({ workout, record, perDay, rarity }: XpValues, milestone: number, challenge: number): Draft => ({
  workout,
  record,
  perDay,
  ...(Object.fromEntries(RARITIES.map((one) => [one, rarity[one]])) as Record<Rarity, number>),
  milestone,
  challenge,
});

export function Experience() {
  const { xp } = settings.value;
  const start = useMemo(() => toDraft(xp.rules[xp.rules.length - 1]!, xp.milestone, xp.challenge), [xp]);
  const { draft, setDraft, dirty } = useDraft("xp", start, "Your new XP values are not saved yet.");
  const [scope, setScope] = useState<"future" | "all">("future");

  const complete = Object.values(draft).every((value) => value !== null);
  const values = complete ? toValues(draft) : null;
  /* The amounts for goals are only what a new goal starts with, so they never touch the past. */
  const earns = (Object.keys(start) as (keyof Draft)[]).some((key) => key !== "milestone" && key !== "challenge" && draft[key] !== start[key]);
  const lines = useMemo(() => (dirty && values && earns && scope === "all" ? consequences(preview(changingXp(values, "all"))) : []), [draft, scope, sources.value]);

  const row = (key: Amount, label: string, note?: string) => (
    <NumberRow key={key} label={label} note={note} unit="XP" value={draft[key]} min={0} max={LIMITS.xp} onChange={(value) => setDraft((now) => ({ ...now, [key]: value }))} />
  );
  const apply = () => {
    if (!values) return;
    const goals = { milestone: draft.milestone!, challenge: draft.challenge! };
    (earns ? saveXp(values, scope, goals) : saveGroup("xp", goals)).then(() => {
      setScope("future");
      toast("XP values saved.", { about: "xp" });
    }, failed);
  };

  if (!xp.on) {
    return (
      <Section title="Experience">
        <SwitchRow label="XP, levels and ranks" note="Switched off right now. Your values are kept." checked={false} onChange={(on) => save(saveGroup("xp", { on }))} />
      </Section>
    );
  }
  return (
    <Section title="Experience" note="XP is for showing up. How heavy or how long you train never changes it.">
      <Group title="Training">
        <div class="rows">
          {row("workout", "Log a workout")}
          <StepperRow label="Workouts a day that earn XP" note="Any more on the same day are saved and counted all the same." value={draft.perDay} min={1} max={10} onChange={(perDay) => setDraft((now) => ({ ...now, perDay }))} />
          {row("record", "Set a personal record", "Once per workout, however many records it holds.")}
        </div>
      </Group>
      <Group title="Unlocking an achievement">
        <div class="rows">{RARITIES.map((rarity) => row(rarity, RARITY_NAMES[rarity]))}</div>
      </Group>
      <Group title="Your own goals" note="What a new one starts with. You can change it for each goal.">
        <div class="rows">
          {row("milestone", "A new milestone")}
          {row("challenge", "A new challenge")}
        </div>
      </Group>
      <button type="button" class="btn btn-bare settings-original" onClick={() => setDraft(toDraft(DEFAULT_XP, 150, 200))}>
        Fill in the original values
      </button>
      <ApplyBar shown={dirty} blocked={!complete} onSave={apply} onDiscard={() => setDraft(start)}>
        {earns && (
          <Choices
            label="Use the new values for"
            value={scope}
            options={[
              { value: "future", label: "Everything from now on" },
              { value: "all", label: "My whole history too" },
            ]}
            onChange={setScope}
          />
        )}
        <p class="small">
          {!complete ? "Fill in every value first." : !earns ? "Goals you already have keep their reward." : scope === "future" ? "What you have earned so far stays the way it is." : lines.length ? lines.join(" ") : "Your total stays the same."}
        </p>
      </ApplyBar>
    </Section>
  );
}

function toValues(draft: Draft): XpValues {
  return {
    workout: draft.workout!,
    record: draft.record!,
    perDay: draft.perDay,
    rarity: Object.fromEntries(RARITIES.map((rarity) => [rarity, draft[rarity]!])) as XpValues["rarity"],
  };
}
