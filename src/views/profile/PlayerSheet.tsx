import { useEffect, useRef, useState } from "preact/hooks";
import { saveProfile } from "@/data/actions.ts";
import { derived, profile } from "@/data/store.ts";
import { titlesOf } from "@/domain/titles.ts";
import type { Profile } from "@/domain/types.ts";
import { LIMITS } from "@/domain/validate.ts";
import { Arch } from "@/ui/Arch.tsx";
import { GlyphPicker } from "@/ui/GlyphPicker.tsx";
import { useOnce } from "@/ui/once.ts";
import { Field, TextField } from "@/ui/parts.tsx";
import { Relic } from "@/ui/Relic.tsx";
import { confirm, openSheet, SheetFrame, useSheet } from "@/ui/sheet.tsx";
import { toast } from "@/ui/toast.tsx";
import "./profile.css";

export function openPlayer(): void {
  openSheet(() => <PlayerSheet />, { kind: "tall", label: "Edit profile" });
}

function PlayerSheet() {
  const sheet = useSheet();
  const [draft, setDraft] = useState<Profile>(() => profile.peek());
  const { busy, once } = useOnce();
  const set = (change: Partial<Profile>) => setDraft((now) => ({ ...now, ...change }));
  const titles = titlesOf(derived.value).filter((title) => title.unlocked);
  const { rank } = derived.value;
  const ranked = titles.some((title) => title.rank);
  const chosen = titles.find((title) => title.id === draft.titleId);

  const touched = useRef(false);
  touched.current = draft !== profile.value && (["name", "motto", "crest", "titleId"] as const).some((key) => draft[key] !== profile.value[key]);
  useEffect(() => {
    sheet.guard(() => !touched.current || confirm({ title: "Leave without saving?", body: <p>Your changes will not be saved.</p>, confirm: "Leave", cancel: "Keep editing", harm: true }));
  }, []);

  const save = () =>
    once(async () => {
      await saveProfile({ name: draft.name.trim(), motto: draft.motto.trim(), crest: draft.crest, titleId: draft.titleId });
      sheet.guard(null);
      sheet.close();
      toast("Profile saved.");
    });

  return (
    <SheetFrame
      title="Edit profile"
      foot={
        <>
          <button type="button" class="btn btn-lit" disabled={busy} onClick={save}>
            Save
          </button>
          <button type="button" class="btn btn-bare" onClick={sheet.close}>
            Cancel
          </button>
        </>
      }
    >
      <div class="stack">
        <div class="title-preview">
          <Arch state="crest">
            <Relic glyph={draft.crest} metal="epic" />
          </Arch>
          <p>
            <span class="display">{draft.name.trim() || "Player"}</span>
            {(chosen || ranked) && <span class="display herald-title">{chosen?.text ?? rank.name}</span>}
          </p>
        </div>
        <TextField label="Name" value={draft.name} max={LIMITS.name} focus onChange={(name) => set({ name })} placeholder="Player" />
        <TextField label="Motto" value={draft.motto} max={120} onChange={(motto) => set({ motto })} placeholder="Optional" />
        {titles.length > 0 && (
          <Field label="Title" hint="You unlock more by ranking up and through some achievements.">
            {(id, note) => (
              <select id={id} class="input" aria-describedby={note} value={chosen?.id ?? ""} onChange={(event) => set({ titleId: event.currentTarget.value || null })}>
                <option value="">{ranked ? `My rank, ${rank.name} right now` : "None"}</option>
                {titles
                  .filter((title) => title.rank?.id !== rank.id)
                  .map((title) => (
                    <option key={title.id} value={title.id}>
                      {title.text}
                    </option>
                  ))}
              </select>
            )}
          </Field>
        )}
        <GlyphPicker label="Crest" value={draft.crest} metal="epic" onChange={(crest) => set({ crest })} />
      </div>
    </SheetFrame>
  );
}
