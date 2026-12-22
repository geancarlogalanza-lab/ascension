import type { ComponentChildren } from "preact";
import { useId } from "preact/hooks";
import { RARITIES, type Rarity } from "@/domain/types.ts";
import { GLYPHS } from "./glyphs.ts";
import { shade } from "./metal.ts";
import { Relic } from "./Relic.tsx";

const FRAME = "M2 149V60Q2 26 60 1 118 26 118 60V149Z";
const RECESS = "M11 138V62Q11 34 60 12 109 34 109 62V138Z";
const INSIDE = { x: 21, y: 53, width: 78, height: 78, viewBox: "0 0 64 64" };

/** The stone arch that everything earned stands in: frame, dark recess, ledge. */
function Alcove({ rim, locked, ledge, class: extra = "", children }: { rim: string; locked?: boolean; ledge?: ComponentChildren; class?: string; children: ComponentChildren }) {
  return (
    <svg class={`niche ${extra}`} viewBox="0 0 120 152" data-locked={locked || undefined} aria-hidden="true">
      <path d={FRAME} fill="var(--stone-2)" />
      <path d="M2 149V60Q2 26 60 1V12Q11 34 11 62V138Z" fill="var(--stone-3)" />
      <path d={RECESS} fill="color-mix(in oklab, var(--ground) 70%, #000)" />
      {children}
      <path d={RECESS} fill="none" stroke={rim} stroke-width="1.4" />
      <path d="M0 137H120V151H0Z" fill="var(--stone-3)" />
      <path d="M0 137.7H120" stroke="var(--iron)" stroke-width="1.4" />
      {ledge}
    </svg>
  );
}

/** Light that fills the recess from behind. */
function Glow({ metal }: { metal: Rarity }) {
  const id = useId();
  return (
    <>
      <radialGradient id={id} cx="50%" cy="62%" r="62%">
        <stop offset="0" stop-color={shade(metal, 0.62)} stop-opacity="0.5" />
        <stop offset="0.5" stop-color={shade(metal, 0.5)} stop-opacity="0.16" />
        <stop offset="1" stop-color={shade(metal, 0.4)} stop-opacity="0" />
      </radialGradient>
      <path d={RECESS} fill={`url(#${id})`} />
    </>
  );
}

/** A relic in its alcove. Locked ones wait there in the dark. */
export function Niche({ glyph, rarity, unlocked, class: extra }: { glyph: string; rarity: Rarity; unlocked: boolean; class?: string }) {
  const { facets } = GLYPHS[glyph] ?? GLYPHS.gem!;
  const metal = unlocked ? rarity : "stone";
  const pips = RARITIES.indexOf(rarity) + 1;
  return (
    <Alcove
      class={extra}
      locked={!unlocked}
      rim={unlocked ? shade(rarity, 0.5) : "var(--line)"}
      ledge={Array.from({ length: pips }, (_, i) => {
        const x = 60 + (i - (pips - 1) / 2) * 11;
        return <path key={i} d={`M${x} 140.5l3 4-3 4-3-4z`} fill={shade(rarity, unlocked ? 0.75 : 0.28)} />;
      })}
    >
      {unlocked && <Glow metal={rarity} />}
      <ellipse cx="60" cy="133" rx="30" ry="4" fill="#000" opacity="0.55" />
      <svg {...INSIDE} class="niche-relic">
        {facets.map(([tone, d], i) => (
          <path key={i} d={d} fill={tone === "lit" ? (unlocked ? "var(--lit-1)" : "#0b0c0e") : tone === "glow" ? (unlocked ? "var(--lit-2)" : "#14171a") : shade(metal, tone)} />
        ))}
      </svg>
    </Alcove>
  );
}

/** A milestone: the sun comes up behind the summit. */
export function Summit({ class: extra }: { class?: string }) {
  const id = useId();
  return (
    <Alcove class={`summit ${extra ?? ""}`} rim="var(--lit-3)">
      <clipPath id={`${id}c`}>
        <path d={RECESS} />
      </clipPath>
      <linearGradient id={`${id}s`} x1="0" y1="1" x2="0" y2="0">
        <stop offset="0.1" style="stop-color:var(--lit-1)" />
        <stop offset="0.45" style="stop-color:var(--lit-2)" />
        <stop offset="0.8" style="stop-color:var(--lit-3)" />
        <stop offset="1" style="stop-color:color-mix(in oklab, var(--lit-3) 45%, var(--ground))" />
      </linearGradient>
      <radialGradient id={`${id}h`}>
        <stop offset="0" style="stop-color:color-mix(in oklab, var(--lit-1) 50%, #fff)" />
        <stop offset="0.42" style="stop-color:color-mix(in oklab, var(--lit-1) 60%, #fff)" />
        <stop offset="0.46" style="stop-color:var(--lit-1);stop-opacity:.55" />
        <stop offset="1" style="stop-color:var(--lit-1);stop-opacity:0" />
      </radialGradient>
      <g clip-path={`url(#${id}c)`}>
        <rect class="summit-sky" x="11" y="12" width="98" height="126" fill={`url(#${id}s)`} />
        <circle class="summit-sun" cx="80" cy="66" r="30" fill={`url(#${id}h)`} />
        <path d="M11 138V108L24 97 37 106 58 84 74 98 88 90 109 110V138Z" fill="color-mix(in oklab, var(--lit-3) 42%, var(--ground))" />
        <path d="M11 138V126L27 112 33 115 52 72 58 82 63 78 82 114 90 109 109 126V138Z" fill="color-mix(in oklab, var(--ground) 82%, #000)" />
        <path d="M52 72L58 82 63 78 82 114 76 110 62 87 58 91Z" fill="color-mix(in oklab, var(--lit-3) 60%, var(--ground))" />
        <g class="summit-flag" fill="color-mix(in oklab, var(--ground) 82%, #000)">
          <path d="M51 74V50H53V74Z" />
          <path d="M53 50L69 55.5 53 61Z" />
        </g>
      </g>
    </Alcove>
  );
}

/** A challenge: two blades meet. */
export function Blades({ class: extra }: { class?: string }) {
  return (
    <Alcove class={`blades ${extra ?? ""}`} rim="var(--lit-3)">
      <g class="blades-glow">
        <Glow metal="legendary" />
      </g>
      <svg {...INSIDE} x="13" y="42" width="94" height="94" overflow="visible">
        <g class="blade blade-left">
          <Relic glyph="sword" metal="uncommon" size={64} />
        </g>
        <g class="blade blade-right">
          <Relic glyph="sword" metal="legendary" size={64} />
        </g>
      </svg>
    </Alcove>
  );
}
