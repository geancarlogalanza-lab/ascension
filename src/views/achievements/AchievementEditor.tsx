import { useEffect, useRef, useState } from "preact/hooks";
import { newId, saveAchievement } from "@/data/actions.ts";
import { nowInstant } from "@/data/clock.ts";
import { derived, settings } from "@/data/store.ts";
import { amountOf, isReached } from "@/domain/measure.ts";
import { RARITIES, type Achievement, type Rarity } from "@/domain/types.ts";
import { LIMITS } from "@/domain/validate.ts";
import { valuesAt } from "@/domain/xp.ts";
import { GlyphPicker } from "@/ui/GlyphPicker.tsx";
import { MeasureFields, readMeasure, startMeasure, type MeasureProblem } from "@/ui/measure.tsx";
import { RARITY_NAMES, shade } from "@/ui/metal.ts";
import { Niche } from "@/ui/Niche.tsx";
import { useOnce } from "@/ui/once.ts";
import { Choices, TextField } from "@/ui/parts.tsx";
import { confirm, openSheet, SheetFrame, useSheet } from "@/ui/sheet.tsx";
import { toast } from "@/ui/toast.tsx";
import "./achievements.css";

export function openAchievementEditor(achievement?: Achievement): void {
  openSheet(() => <AchievementEditor achievement={achievement} />, { kind: "tall", label: achievement ? "Edit achievement" : "Create an achievement" });
}

const blank = (): Achievement => ({ id: newId(), group: "own", name: "", description: "", rarity: "common", glyph: "gem", measure: null, title: "", createdAt: nowInstant(), updatedAt: "" });

function AchievementEditor({ achievement }: { achievement?: Achievement }) {
  const sheet = useSheet();
  const [first] = useState(() => achievement ?? blank());
  const [draft, setDraft] = useState(first);
  const [auto, setAuto] = useState(Boolean(first.measure));
  const [measure, setMeasure] = useState(() => startMeasure(first.measure));
  const [nameError, setNameError] = useState<string | null>(null);
  const [problem, setProblem] = useState<MeasureProblem | null>(null);
  const { busy, once } = useOnce();
  const body = useRef<HTMLDivElement>(null);
  const set = (change: Partial<Achievement>) => setDraft((now) => ({ ...now, ...change }));

  const touched = useRef(false);
  touched.current = touched.current || draft !== first;
  useEffect(() => {
    sheet.guard(() => !touched.current || confirm({ title: "Leave without saving?", body: <p>This achievement will not be saved.</p>, confirm: "Leave", cancel: "Keep editing", harm: true }));
  }, []);

  const read = readMeasure(measure);
  const already = auto && "measure" in read && !(read.exercise && !read.measure.exerciseId) && isReached(amountOf(read.measure, derived.value.world), read.measure.target);
  const values = valuesAt(settings.value.xp.rules, nowInstant()).rarity;

  const save = () => {
    const name = draft.name.trim();
    const wrong = auto && "problem" in read ? read.problem : null;
    setNameError(name ? null : "Give it a name.");
    setProblem(wrong);
    if (!name || wrong) {
      requestAnimationFrame(() => body.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    once(async () => {
      const condition = auto && "measure" in read ? read : null;
      await saveAchievement({ ...draft, name, description: draft.description.trim(), title: draft.title.trim(), measure: condition?.measure ?? null }, condition?.exercise);
      sheet.guard(null);
      sheet.close();
      toast(achievement ? "Achievement saved." : "Achievement created.");
    });
  };

  return (
    <SheetFrame
      title={achievement ? "Edit achievement" : "Create an achievement"}
      foot={
        <>
          <button type="button" class="btn btn-lit" disabled={busy} onClick={save}>
            {achievement ? "Save changes" : "Create achievement"}
          </button>
          <button type="button" class="btn btn-bare" onClick={sheet.close}>
            Cancel
          </button>
        </>
      }
    >
      <div class="stack" ref={body}>
        <div class="forge">
          <Niche glyph={draft.glyph} rarity={draft.rarity} unlocked />
          <div class="stack">
            <TextField label="Name" value={draft.name} max={LIMITS.name} error={nameError} focus onChange={(name) => { set({ name }); setNameError(null); }} />
            <TextField label="Description" value={draft.description} max={LIMITS.description} onChange={(description) => set({ description })} placeholder="Optional" />
          </div>
        </div>
        <Choices<Rarity>
          label={settings.value.xp.on ? `Rarity, worth ${values[draft.rarity]} XP` : "Rarity"}
          value={draft.rarity}
          options={RARITIES.map((rarity) => ({
            value: rarity,
            label: (
              <>
                <i class="metal" style={{ background: `linear-gradient(135deg, ${shade(rarity, 0.95)}, ${shade(rarity, 0.5)} 55%, ${shade(rarity, 0.2)})` }} />
                {RARITY_NAMES[rarity]}
              </>
            ),
          }))}
          onChange={(rarity) => set({ rarity })}
        />
        <GlyphPicker label="Relic" value={draft.glyph} metal={draft.rarity} onChange={(glyph) => set({ glyph })} />
        <Choices
          label="Unlocks"
          value={auto ? "auto" : "self"}
          options={[
            { value: "self", label: "When I say so" },
            { value: "auto", label: "By a condition" },
          ]}
          onChange={(value) => {
            setAuto(value === "auto");
            touched.current = true;
          }}
        />
        {auto && (
          <MeasureFields
            draft={measure}
            kind="achievement"
            problem={problem}
            onChange={(change) => {
              setMeasure((now) => ({ ...now, ...change }));
              setProblem(null);
              touched.current = true;
            }}
          />
        )}
        {already && <p class="quiet">You have already done this, so it unlocks as soon as you save it.</p>}
        <TextField label="Title it grants" value={draft.title} max={40} onChange={(title) => set({ title })} placeholder="Optional, such as the Wanderer" hint="You can wear it next to your name once it is unlocked." />
      </div>
    </SheetFrame>
  );
}
