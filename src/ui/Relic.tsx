import type { Rarity } from "@/domain/types.ts";
import { GLYPHS } from "./glyphs.ts";
import { shade } from "./metal.ts";

/** A relic in its metal, or as dark stone while it is locked. */
export function Relic({ glyph, metal, size, class: extra = "" }: { glyph: string; metal: Rarity | "stone"; size?: number; class?: string }) {
  const { facets } = GLYPHS[glyph] ?? GLYPHS.gem!;
  const dark = metal === "stone";
  return (
    <svg class={`relic ${extra}`} viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
      {facets.map(([tone, d], i) => (
        <path key={i} d={d} fill={tone === "lit" ? (dark ? "#0b0c0e" : "var(--lit-1)") : tone === "glow" ? (dark ? "#14171a" : "var(--lit-2)") : shade(metal, tone)} />
      ))}
    </svg>
  );
}
