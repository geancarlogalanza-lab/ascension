import { useId } from "preact/hooks";
import type { Rarity } from "@/domain/types.ts";
import { GLYPH_IDS } from "./glyphs.ts";
import { Relic } from "./Relic.tsx";

export function GlyphPicker({ label, value, metal, onChange }: { label: string; value: string; metal: Rarity; onChange: (glyph: string) => void }) {
  const name = useId();
  return (
    <fieldset class="field">
      <legend class="field-label">{label}</legend>
      <div class="glyph-grid">
        {GLYPH_IDS.map((glyph) => (
          <label key={glyph} title={glyph}>
            <input type="radio" name={name} checked={value === glyph} aria-label={glyph} onChange={() => onChange(glyph)} />
            <Relic glyph={glyph} metal={metal} />
          </label>
        ))}
      </div>
    </fieldset>
  );
}
