import { memo } from "preact/compat";
import { useId, useMemo } from "preact/hooks";
import type { Rank } from "@/domain/types.ts";
import { floorAt, WINDOWS, type Floor, type View } from "./geometry.ts";

/** The view on the dashboard: standing at the foot of the current floor, looking up. */
export const HERO_VIEW: View = { width: 620, height: 640, cx: 310, vy: -230, foot: 500, spread: 0.158 };

type Props = {
  level: number;
  /** How far into the level, from 0 to 1. Each tenth lights a window. */
  share: number;
  ranks: Rank[];
  view?: View;
  above?: number;
  below?: number;
  /** Names the next rank on the floor where it begins. */
  label?: boolean;
  class?: string;
};

type Built = Floor & { lit: string; number: number; gate: Rank | undefined };

/**
 * The tower. Every finished level is a lit floor, the current one lights up window by window, and
 * ranks begin at floors with spikes. It is a picture of numbers that are written out next to it.
 */
export const Spire = memo(function Spire({ level, share, ranks, view = HERO_VIEW, above = 16, below = 3, label = false, class: extra = "" }: Props) {
  const id = useId();
  const floors = useMemo(() => {
    const built: Built[] = [];
    // From the top down, so nearer ledges cover the floors behind them.
    for (let offset = above; offset >= -below; offset--) {
      const number = level + offset;
      const gate = number > 1 ? ranks.find((rank) => rank.level === number) : undefined;
      const floor = floorAt(view, offset, Boolean(gate));
      built.push({ ...floor, number, gate, lit: floor.windows.join("") });
    }
    return built;
  }, [level, ranks, view, above, below]);

  const next = label ? floors.findLast((floor) => floor.offset > 0 && floor.gate) : undefined;

  return (
    <div class={`spire ${extra}`} aria-hidden="true">
    <svg class="spire-tower" viewBox={`0 0 ${view.width} ${view.height}`}>
      <defs>
        <linearGradient id={`${id}w`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" style="stop-color:var(--lit-1)" />
          <stop offset=".5" style="stop-color:var(--lit-2)" />
          <stop offset="1" style="stop-color:var(--lit-3)" />
        </linearGradient>
      </defs>
      {floors.map((floor) => (
        <g key={floor.number}>
          <path d={floor.left} fill="var(--wall-l)" />
          <path d={floor.front} fill="var(--wall-f)" />
          <path d={floor.right} fill="var(--wall-r)" />
          {floor.number >= 1 &&
            (floor.offset < 0 ? (
              <path d={floor.lit} fill={`url(#${id}w)`} />
            ) : (
              <path d={floor.lit} fill="var(--ground)" stroke="var(--rim)" stroke-width="0.8" />
            ))}
          {floor.offset === 0 &&
            floor.windows.map((window, i) => (
              <path key={i} class="spire-window" d={window} fill={`url(#${id}w)`} style={{ opacity: Math.min(1, Math.max(0, share * WINDOWS - i)), "--i": String(i) }} />
            ))}
          <path d={floor.under} fill="#000" opacity="0.6" />
          <path d={floor.ledgeLeft} fill="var(--rim)" />
          <path d={floor.ledgeFront} fill="var(--line)" />
          <path d={floor.ledgeRight} fill="var(--stone-2)" />
          <path d={floor.rim} fill="none" stroke={floor.offset < 0 ? "var(--lit-3)" : "var(--iron)"} />
          {floor.spikes && <path d={floor.spikes} fill="var(--line)" stroke="var(--iron)" stroke-width="0.7" />}
        </g>
      ))}
      </svg>
      {next?.gate && (
        <svg class="spire-gate" viewBox={`0 0 ${view.width} ${view.height}`}>
          <path d={`M${next.anchor[0] + 10} ${next.anchor[1]}h34`} />
          <text x={next.anchor[0] + 52} y={next.anchor[1] + 5}>
            {next.gate.name}
            <tspan class="spire-gate-level"> at level {next.gate.level}</tspan>
          </text>
        </svg>
      )}
    </div>
  );
});
