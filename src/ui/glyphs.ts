/*
  The relics, drawn as faceted metal on a 64 x 64 grid.

  Every shape is a list of flat facets with a brightness from 0 (in shadow) to 1 (facing the light).
  The light comes from the upper left, as it does on the spire. Color is applied when a relic is
  drawn, so one drawing serves every rarity as well as the dark, locked version.
*/

export type Tone = number | "lit" | "glow";
export type Facet = readonly [tone: Tone, path: string];

type Point = readonly [number, number];

const f = (value: number) => +value.toFixed(2);
const path = (points: readonly Point[]) => `M${points.map(([x, y]) => `${f(x)} ${f(y)}`).join("L")}Z`;
const polar = (radius: number, degrees: number, cx = 32, cy = 32): Point => [
  cx + radius * Math.cos((degrees * Math.PI) / 180),
  cy + radius * Math.sin((degrees * Math.PI) / 180),
];
/** Brightness of a facet that faces this way. -135 degrees points at the light. */
const facing = (degrees: number, low = 0.12, high = 0.95) => low + (high - low) * (0.5 + 0.5 * Math.cos(((degrees + 135) * Math.PI) / 180));
const mirror = (points: readonly Point[]): Point[] => points.map(([x, y]): Point => [64 - x, y]);
const turn = (points: readonly Point[], degrees: number, cx = 32, cy = 32): Point[] => {
  const [cos, sin] = [Math.cos((degrees * Math.PI) / 180), Math.sin((degrees * Math.PI) / 180)];
  return points.map(([x, y]): Point => [cx + (x - cx) * cos - (y - cy) * sin, cy + (x - cx) * sin + (y - cy) * cos]);
};

/** A ring of flat facets. `inward` lights it like the inside of a bowl. */
function ring(outer: number, inner: number, sides: number, options: { cx?: number; cy?: number; phase?: number; inward?: boolean; low?: number; high?: number } = {}): Facet[] {
  const { cx = 32, cy = 32, phase = 180 / sides, inward = false, low, high } = options;
  const step = 360 / sides;
  return Array.from({ length: sides }, (_, i): Facet => {
    const a = phase + i * step;
    const middle = a + step / 2 + (inward ? 180 : 0);
    return [facing(middle, low, high), path([polar(outer, a, cx, cy), polar(outer, a + step, cx, cy), polar(inner, a + step, cx, cy), polar(inner, a, cx, cy)])];
  });
}

/** A long spike folded along its middle, pointing outwards from a center. */
function spike(degrees: number, from: number, to: number, width: number, cx = 32, cy = 32, low = 0.15, high = 1): Facet[] {
  const tip = polar(to, degrees, cx, cy);
  const base = polar(from, degrees, cx, cy);
  const side = (offset: number): Point => {
    const [x, y] = polar(width, degrees + offset, 0, 0);
    return [base[0] + x, base[1] + y];
  };
  return [
    [facing(degrees - 90, low, high), path([tip, side(-90), base])],
    [facing(degrees + 90, low, high), path([tip, side(90), base])],
  ];
}

const both = (tone: number, dark: number, points: Point[]): Facet[] => [
  [tone, path(points)],
  [dark, path(mirror(points))],
];

const leaf = (x: number, y: number, degrees: number, length: number, width: number): Facet[] => {
  const tip: Point = [x + length * Math.cos((degrees * Math.PI) / 180), y + length * Math.sin((degrees * Math.PI) / 180)];
  const mid: Point = [x + (tip[0] - x) * 0.45, y + (tip[1] - y) * 0.45];
  const [dx, dy] = polar(width, degrees + 90, 0, 0);
  return [
    [facing(degrees - 90, 0.2, 1), path([[x, y], [mid[0] - dx, mid[1] - dy], tip])],
    [facing(degrees + 90, 0.2, 1), path([[x, y], [mid[0] + dx, mid[1] + dy], tip])],
  ];
};

const flame = (cx: number, top: number, height: number): Facet[] => {
  const u = height / 24;
  const X = (value: number) => f(cx + value * u);
  const Y = (value: number) => f(top + value * u);
  return [
    ["glow", `M${X(0)} ${Y(0)}C${X(2.5)} ${Y(6.5)} ${X(9)} ${Y(9)} ${X(9)} ${Y(16)}C${X(9)} ${Y(21)} ${X(5)} ${Y(24)} ${X(0)} ${Y(24)}C${X(-5)} ${Y(24)} ${X(-9)} ${Y(21)} ${X(-9)} ${Y(16)}C${X(-9)} ${Y(12)} ${X(-6.4)} ${Y(9.6)} ${X(-5)} ${Y(6.6)}C${X(-4.2)} ${Y(8.6)} ${X(-3.4)} ${Y(9.6)} ${X(-2)} ${Y(10)}C${X(-2.6)} ${Y(6.6)} ${X(-1.8)} ${Y(3)} ${X(0)} ${Y(0)}Z`],
    ["lit", `M${X(0.4)} ${Y(9)}C${X(1.8)} ${Y(12.6)} ${X(5)} ${Y(14)} ${X(5)} ${Y(18.2)}C${X(5)} ${Y(21.6)} ${X(3)} ${Y(24)} ${X(0)} ${Y(24)}C${X(-3)} ${Y(24)} ${X(-5)} ${Y(21.8)} ${X(-5)} ${Y(18.8)}C${X(-5)} ${Y(16.4)} ${X(-3.4)} ${Y(15.2)} ${X(-2.6)} ${Y(13.4)}C${X(-2)} ${Y(14.6)} ${X(-1.4)} ${Y(15)} ${X(-0.6)} ${Y(15.2)}C${X(-0.8)} ${Y(13)} ${X(-0.4)} ${Y(10.8)} ${X(0.4)} ${Y(9)}Z`],
  ];
};

const gem = (cx: number, cy: number, w: number, h: number, lit = false): Facet[] =>
  lit
    ? [
        ["lit", path([[cx, cy - h], [cx - w, cy], [cx, cy + h]])],
        ["glow", path([[cx, cy - h], [cx + w, cy], [cx, cy + h]])],
      ]
    : [
        [1, path([[cx, cy - h], [cx - w, cy], [cx, cy]])],
        [0.72, path([[cx, cy - h], [cx + w, cy], [cx, cy]])],
        [0.5, path([[cx, cy + h], [cx - w, cy], [cx, cy]])],
        [0.2, path([[cx, cy + h], [cx + w, cy], [cx, cy]])],
      ];

const block = (x: number, y: number, w: number, h: number, high = 0.9, low = 0.35, cut = 0.42): Facet[] => [
  [high, path([[x, y], [x + w, y], [x + w, y + h * cut], [x, y + h * cut]])],
  [low, path([[x, y + h * cut], [x + w, y + h * cut], [x + w, y + h], [x, y + h]])],
];

const turned = (facets: Facet[], degrees: number): Facet[] =>
  facets.map(([tone, d]) => [
    tone,
    d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x: string, y: string) => {
      const [[px, py]] = turn([[+x, +y]], degrees) as [Point];
      return `${f(px)} ${f(py)}`;
    }),
  ]);

/* ------------------------------------------------------------------ the shapes */

const bar = (): Facet[] => [
  ...block(5, 30, 54, 4, 0.95, 0.4),
  ...block(8, 25, 4, 14, 0.7, 0.3),
  ...block(52, 25, 4, 14, 0.7, 0.3),
  ...block(13, 17, 5, 30, 0.85, 0.3),
  ...block(46, 17, 5, 30, 0.85, 0.3),
  ...block(19, 12, 5.5, 40, 1, 0.38),
  ...block(39.5, 12, 5.5, 40, 1, 0.38),
];

const feathers = (cx: number, cy: number, spread: [number, number][], width: number): Facet[] =>
  spread.flatMap(([degrees, length]) => {
    const left = leaf(cx, cy, degrees, length, width);
    const right = leaf(64 - cx, cy, 180 - degrees, length, width);
    return [...left, ...right];
  });

const tower = (): Facet[] => {
  const out: Facet[] = [];
  let y = 57;
  let w = 15;
  let h = 13;
  for (let floor = 0; floor < 4; floor++) {
    const top = y - h;
    const w2 = w * 0.82;
    const [i, i2] = [w * 0.42, w2 * 0.42];
    const d = w * 0.12;
    out.push(
      [0.62, path([[32 - w, y + d], [32 - i, y], [32 - i2, top], [32 - w2, top + d]])],
      [0.42, path([[32 - i, y], [32 + i, y], [32 + i2, top], [32 - i2, top]])],
      [0.16, path([[32 + i, y], [32 + w, y + d], [32 + w2, top + d], [32 + i2, top]])],
      [0.95, path([[32 - w * 1.12, y + d + 1.6], [32 - i * 1.12, y + 1], [32 - i * 1.12, y - 1.4], [32 - w * 1.12, y + d - 1]])],
      [0.75, path([[32 - i * 1.12, y + 1], [32 + i * 1.12, y + 1], [32 + i * 1.12, y - 1.4], [32 - i * 1.12, y - 1.4]])],
      [0.32, path([[32 + i * 1.12, y + 1], [32 + w * 1.12, y + d + 1.6], [32 + w * 1.12, y + d - 1], [32 + i * 1.12, y - 1.4]])],
    );
    for (const x of [-0.5, 0.5]) {
      const [cx, ww, hh] = [32 + x * i, i * 0.24, h * 0.5];
      out.push(["lit", path([[cx - ww, y - h * 0.24], [cx - ww, y - h * 0.24 - hh * 0.6], [cx, y - h * 0.24 - hh], [cx + ww, y - h * 0.24 - hh * 0.6], [cx + ww, y - h * 0.24]])]);
    }
    y = top;
    w = w2;
    h *= 0.86;
  }
  out.push([0.9, path([[32 - w, y + w * 0.12], [32, y - 14], [32, y]])], [0.25, path([[32 + w, y + w * 0.12], [32, y - 14], [32, y]])]);
  return out;
};

const link = (cx: number, cy: number, w: number, h: number, t: number): Facet[] => {
  const c = w * 0.62;
  const outer: Point[] = [[cx - w + c, cy - h], [cx + w - c, cy - h], [cx + w, cy - h + c], [cx + w, cy + h - c], [cx + w - c, cy + h], [cx - w + c, cy + h], [cx - w, cy + h - c], [cx - w, cy - h + c]];
  const inner = outer.map(([x, y]): Point => [cx + (x - cx) * ((w - t) / w), cy + (y - cy) * ((h - t) / h)]);
  const angles = [-90, -45, 0, 45, 90, 135, 180, -135];
  return outer.map((point, i) => [facing(angles[i]!, 0.2, 1), path([point, outer[(i + 1) % 8]!, inner[(i + 1) % 8]!, inner[i]!])]);
};

export const GLYPHS: Record<string, { name: string; facets: Facet[] }> = {
  torch: {
    name: "Torch",
    facets: [
      ...flame(32, 3, 27),
      ...both(0.8, 0.35, [[28.5, 37], [32, 37], [32, 61], [30.3, 59]]),
      ...both(1, 0.5, [[21, 29], [32, 29], [32, 38], [26, 38]]),
      ...both(0.6, 0.2, [[26, 38], [32, 38], [32, 41], [27.4, 41]]),
    ],
  },
  barbell: { name: "Barbell", facets: turned(bar(), -32) },
  anvil: {
    name: "Anvil",
    facets: [
      [1, "M7 19L46 19L57 23L10 23Z"],
      [0.62, "M10 23L32 23L32 34L25 34Q13 33 10 23Z"],
      [0.42, "M32 23L57 23Q50 31 41 32L38 34L32 34Z"],
      [0.5, "M25 34L32 34L32 43L25.5 43Q27.4 38 25 34Z"],
      [0.2, "M32 34L38 34Q36.4 38 38.5 43L32 43Z"],
      [0.9, "M25.5 43L38.5 43L45 48L19 48Z"],
      [0.55, "M19 48L32 48L32 55L16 55Z"],
      [0.18, "M32 48L45 48L48 55L32 55Z"],
    ],
  },
  plate: {
    name: "Weight plate",
    facets: [
      ...ring(28, 20.5, 16),
      ...ring(20.5, 18, 16, { inward: true, low: 0.05, high: 0.6 }),
      ...ring(18, 9.5, 16, { low: 0.25, high: 0.7 }),
      ...ring(9.5, 4.6, 8),
      ...ring(4.6, 3, 8, { inward: true, low: 0, high: 0.4 }),
    ],
  },
  laurel: {
    name: "Laurel",
    facets: [
      ...Array.from({ length: 7 }, (_, i) => {
        const a = 118 + i * 23;
        const [x, y] = polar(20, a, 32, 33);
        const outer = leaf(x, y, a + 62, 13.5 - i * 0.7, 3.4);
        const inner = leaf(x, y, a + 128, 10.5 - i * 0.6, 2.8);
        const flip = ([tone, d]: Facet): Facet => [typeof tone === "number" ? Math.max(0.12, tone * 0.72) : tone, d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_m, px: string, py: string) => `${f(64 - +px)} ${py}`)];
        return [...inner, ...outer, ...[...inner, ...outer].map(flip)];
      }).flat(),
      ...gem(32, 33, 6.5, 9.5, true),
      ...gem(32, 55, 3.4, 4.4),
    ],
  },
  spire: { name: "Spire", facets: tower() },
  sun: {
    name: "Sun",
    facets: [
      ...Array.from({ length: 8 }, (_, i) => spike(i * 45 + 22.5, 13, 23, 3.4)).flat(),
      ...Array.from({ length: 8 }, (_, i) => spike(i * 45 - 90, 13, 30, 4.4)).flat(),
      ...ring(14.5, 10.5, 8),
      ["lit", path(Array.from({ length: 8 }, (_, i) => polar(10.5, 22.5 + i * 45)))],
    ],
  },
  flame: { name: "Flame", facets: [...flame(32, 6, 46), ...both(0.8, 0.3, [[18, 55], [32, 55], [32, 60], [21, 60]])] },
  chain: {
    name: "Chain",
    facets: [
      ...link(32, 13, 8.5, 11.5, 4.2),
      ...link(32, 51, 8.5, 11.5, 4.2),
      ...link(32, 32, 8.5, 13.5, 4.2),
      [1, path([[25, 19.5], [29, 19.5], [29, 23.5], [25, 23.5]])],
      [0.35, path([[35, 40.5], [39, 40.5], [39, 44.5], [35, 44.5]])],
    ],
  },
  hourglass: {
    name: "Hourglass",
    facets: [
      [0.28, path([[19, 13], [32, 13], [32, 32], [30.4, 32]])],
      [0.14, path([[45, 13], [32, 13], [32, 32], [33.6, 32]])],
      [0.28, path([[19, 51], [32, 51], [32, 32], [30.4, 32]])],
      [0.14, path([[45, 51], [32, 51], [32, 32], [33.6, 32]])],
      ["lit", path([[24.4, 22], [39.6, 22], [32.8, 32], [31.2, 32]])],
      ["glow", path([[31.4, 32], [32.6, 32], [32.6, 44], [40.5, 51], [23.5, 51], [31.4, 44]])],
      ...block(14, 7, 36, 6, 1, 0.45),
      ...block(14, 51, 36, 6, 0.85, 0.3),
      ...block(15.5, 13, 2.6, 38, 0.9, 0.6),
      ...block(46, 13, 2.6, 38, 0.35, 0.2),
    ],
  },
  brazier: {
    name: "Brazier",
    facets: [
      ...flame(32, 2, 32),
      ...both(1, 0.5, [[13, 31], [32, 31], [32, 34.5], [14, 34.5]]),
      ...both(0.7, 0.25, [[14, 34.5], [32, 34.5], [32, 45], [23, 43]]),
      ...both(0.85, 0.35, [[28.6, 45], [32, 45], [32, 52], [29.4, 52]]),
      ...both(0.65, 0.2, [[22, 58], [29.4, 52], [32, 52], [32, 56], [25, 60]]),
    ],
  },
  wings: {
    name: "Wings",
    facets: [
      ...feathers(28, 41, [[-158, 21], [-170, 18], [178, 15]], 3.1),
      ...feathers(28, 37, [[-119, 31], [-129, 30], [-139, 27.5], [-149, 24.5]], 3.7),
      ...gem(32, 41, 5.4, 15, true),
    ],
  },
  shield: {
    name: "Shield",
    facets: [
      ...both(1, 0.55, [[32, 4], [32, 9], [15, 14], [10, 10.5]]),
      ...both(0.8, 0.3, [[10, 10.5], [15, 14], [15, 33], [10, 34]]),
      ...both(0.5, 0.16, [[10, 34], [15, 33], [32, 54], [32, 60]]),
      ...both(0.68, 0.42, [[32, 9], [32, 31], [15, 31], [15, 14]]),
      ...both(0.4, 0.2, [[15, 31], [32, 31], [32, 54], [15, 33]]),
      ...gem(32, 30, 6, 10, true),
    ],
  },
  moon: {
    name: "Moon",
    facets: [
      [1, "M40 6C24 7 12 18 12 32L20 32C20 21 28 11 40 6Z"],
      [0.6, "M12 32C12 46 24 57 40 58C28 53 20 43 20 32Z"],
      ["lit", path([[42, 20], [44, 28], [52, 31], [44, 34], [42, 42], [40, 34], [32, 31], [40, 28]])],
    ],
  },
  phoenix: {
    name: "Phoenix",
    facets: [
      ...feathers(29, 35, [[-112, 28], [-124, 28.5], [-137, 26], [-151, 22], [-166, 17]], 3.5),
      ["glow", path([[32, 38], [25, 48], [21, 60], [29, 54], [32, 62], [35, 54], [43, 60], [39, 48]])],
      ["lit", path([[32, 40], [28.4, 49], [32, 57], [35.6, 49]])],
      ...both(1, 0.4, [[32, 15], [28.6, 21], [27, 32], [32, 43]]),
      ...both(0.9, 0.5, [[32, 9], [29, 15], [32, 19]]),
    ],
  },
  hammer: {
    name: "Hammer",
    facets: turned(
      [
        [1, "M13 10L51 10L47 15L17 15Z"],
        [0.66, "M13 10L17 15L17 25L13 28Z"],
        [0.5, "M17 15L47 15L47 25L17 25Z"],
        [0.16, "M51 10L47 15L47 25L51 28Z"],
        [0.28, "M13 28L17 25L47 25L51 28Z"],
        ...both(0.85, 0.35, [[29, 28], [32, 28], [32, 60], [29, 60]]),
        ...both(1, 0.5, [[27.8, 48], [32, 48], [32, 50.4], [27.8, 50.4]]),
        ...both(1, 0.5, [[27.8, 54], [32, 54], [32, 56.4], [27.8, 56.4]]),
        ["lit", path([[32, 16], [35.5, 20], [32, 24], [28.5, 20]])],
      ],
      18,
    ),
  },
  sword: {
    name: "Sword",
    facets: [
      ...both(1, 0.42, [[32, 2], [32, 42], [28, 42], [28, 9]]),
      ...both(0.95, 0.45, [[18, 42], [32, 41], [32, 46], [20, 46.5], [16, 44]]),
      ...both(0.6, 0.22, [[30, 46], [32, 46], [32, 56], [30, 56]]),
      ...gem(32, 58.4, 3.6, 4.2, true),
    ],
  },
  crown: {
    name: "Crown",
    facets: [
      [0.75, path([[9, 21], [15, 47], [23.5, 47], [20.5, 33]])],
      [0.3, path([[55, 21], [49, 47], [40.5, 47], [43.5, 33]])],
      [1, path([[20.5, 33], [23.5, 47], [32, 47], [32, 12]])],
      [0.5, path([[43.5, 33], [40.5, 47], [32, 47], [32, 12]])],
      ...block(14, 47, 36, 8, 0.95, 0.4),
      ...gem(9, 18, 3, 3.6),
      ...gem(55, 18, 3, 3.6),
      ...gem(32, 9, 3.4, 4.2, true),
      ...gem(32, 51, 3.2, 2.8, true),
      ...gem(22, 51, 2.2, 2, true),
      ...gem(42, 51, 2.2, 2, true),
    ],
  },
  scroll: {
    name: "Scroll",
    facets: [
      [0.72, "M18 14L46 14L46 50L18 50Z"],
      [0.5, "M32 14L46 14L46 50L32 50Z"],
      [0.12, "M23 22L41 22L41 24L23 24ZM23 28L41 28L41 30L23 30ZM23 34L35 34L35 36L23 36Z"],
      ...block(13, 8, 38, 8, 1, 0.45),
      ...block(13, 48, 38, 8, 0.85, 0.3),
      ...gem(32, 43, 3.6, 4.4, true),
    ],
  },
  kettlebell: {
    name: "Kettlebell",
    facets: [
      [1, path([[20, 26], [23, 9], [28, 5], [30, 10], [27.4, 12.4], [25.6, 26]])],
      [0.8, path([[28, 5], [36, 5], [34, 10], [30, 10]])],
      [0.35, path([[44, 26], [41, 9], [36, 5], [34, 10], [36.6, 12.4], [38.4, 26]])],
      ...ring(20, 13, 10, { cy: 40, phase: 0 }),
      ...ring(13, 11, 10, { cy: 40, phase: 0, inward: true, low: 0.1, high: 0.6 }),
      [0.45, path(Array.from({ length: 10 }, (_, i) => polar(11, i * 36, 32, 40)))],
      ...gem(32, 40, 4.4, 6, true),
    ],
  },
  key: {
    name: "Key",
    facets: [
      ...ring(13, 7, 8, { cy: 17 }),
      ...gem(32, 17, 3.4, 4.6, true),
      ...both(0.95, 0.42, [[29.4, 30], [32, 30], [32, 60], [29.4, 60]]),
      ...both(1, 0.5, [[26, 30], [32, 30], [32, 33.4], [26, 33.4]]),
      [0.7, path([[34.6, 45], [43, 45], [43, 49], [34.6, 49]])],
      [0.45, path([[34.6, 53], [46, 53], [46, 60], [41, 60], [41, 57], [34.6, 57]])],
    ],
  },
  gate: {
    name: "Gate",
    facets: [
      [0.08, "M19 56L19 30Q19 19 32 12Q45 19 45 30L45 56Z"],
      ["glow", "M29.6 56L29.6 21L32 17.6L34.4 21L34.4 56Z"],
      [0.75, "M23.2 56L23.2 24L25.4 22L25.4 56ZM38.6 56L38.6 22L40.8 24L40.8 56ZM19 33L45 33L45 35L19 35ZM19 44L45 44L45 46L19 46Z"],
      [1, "M12 56L12 30Q12 13 32 4L32 12Q19 19 19 30L19 56Z"],
      [0.38, "M52 56L52 30Q52 13 32 4L32 12Q45 19 45 30L45 56Z"],
      ...block(8, 55, 48, 5, 0.9, 0.35),
      ...gem(32, 8.4, 3.4, 4.4),
    ],
  },
  peak: {
    name: "Peak",
    facets: [
      [0.4, path([[44, 28], [36, 44], [40, 56], [60, 56]])],
      [0.7, path([[44, 28], [36, 44], [34, 56], [42, 56]])],
      [0.8, path([[26, 18], [4, 56], [26, 56], [30, 38]])],
      [0.28, path([[26, 18], [30, 38], [26, 56], [48, 56]])],
      [1, path([[26, 18], [18, 32], [22, 30], [25, 34], [27, 29]])],
      [0.62, path([[26, 18], [27, 29], [31, 33], [34, 32]])],
      [0.9, path([[25.2, 4], [26.8, 4], [26.8, 18], [25.2, 18]])],
      ["lit", path([[26.8, 4], [40, 8], [26.8, 12.4]])],
    ],
  },
  compass: {
    name: "Compass",
    facets: [
      ...ring(22, 18.6, 16, { low: 0.15, high: 0.8 }),
      ...[45, 135, 225, 315].flatMap((degrees) => spike(degrees, 0, 17, 4)),
      ...[0, 90, 180, 270].flatMap((degrees) => spike(degrees, 0, 30, 5.4)),
      ["lit", path([polar(4, 0), polar(4, 90), polar(4, 180), polar(4, 270)])],
    ],
  },
  gem: {
    name: "Gem",
    facets: [
      [1, path([[18, 12], [26, 12], [21, 24], [8, 24]])],
      [0.85, path([[26, 12], [38, 12], [43, 24], [21, 24]])],
      [0.45, path([[38, 12], [46, 12], [56, 24], [43, 24]])],
      [0.7, path([[8, 24], [21, 24], [32, 56]])],
      ["lit", path([[21, 24], [43, 24], [32, 56]])],
      [0.2, path([[43, 24], [56, 24], [32, 56]])],
    ],
  },
  star: { name: "Star", facets: [...Array.from({ length: 5 }, (_, i) => spike(i * 72 - 90, 0, 30, 9.6)).flat(), ["lit", path(Array.from({ length: 5 }, (_, i) => polar(5, i * 72 - 54)))]] },
  bolt: {
    name: "Bolt",
    facets: [
      ["lit", path([[38, 3], [15, 35], [29, 35], [33.5, 19]])],
      ["glow", path([[26, 61], [49, 27], [35, 27], [30, 45]])],
      ["glow", path([[33.5, 19], [29, 35], [30, 45], [35, 27]])],
    ],
  },
  heart: {
    name: "Heart",
    facets: [
      [1, path([[32, 20], [24, 10], [13, 12], [20, 26]])],
      [0.7, path([[13, 12], [7, 23], [11, 35], [20, 26]])],
      [0.5, path([[11, 35], [32, 57], [20, 26]])],
      ["lit", path([[32, 20], [20, 26], [32, 57], [44, 26]])],
      [0.7, path([[32, 20], [40, 10], [51, 12], [44, 26]])],
      [0.35, path([[51, 12], [57, 23], [53, 35], [44, 26]])],
      [0.18, path([[53, 35], [32, 57], [44, 26]])],
    ],
  },
  axe: {
    name: "Axe",
    facets: [
      ...both(0.9, 0.35, [[29.6, 6], [32, 4], [32, 60], [29.6, 60]]),
      [1, "M29 12Q18 14 9 8Q5 20 9 33Q18 26 29 28Z"],
      [0.55, "M9 8Q5 20 9 33L13 29.6Q10.4 20 13 10Z"],
      [0.42, "M35 12Q46 14 55 8Q59 20 55 33Q46 26 35 28Z"],
      [0.16, "M55 8Q59 20 55 33L51 29.6Q53.6 20 51 10Z"],
      ...gem(32, 20, 4, 6, true),
    ],
  },
  dumbbell: {
    name: "Dumbbell",
    facets: turned(
      [
        ...block(22, 28.5, 20, 7, 0.95, 0.4),
        ...block(16, 17, 7, 30, 1, 0.4),
        ...block(41, 17, 7, 30, 1, 0.4),
        ...block(9, 21, 7, 22, 0.75, 0.3),
        ...block(48, 21, 7, 22, 0.75, 0.3),
      ],
      -32,
    ),
  },
  seal: {
    name: "Seal",
    facets: [
      [0.55, path([[22, 36], [31, 38], [27, 61], [22.5, 54], [15, 56]])],
      [0.25, path([[42, 36], [33, 38], [37, 61], [41.5, 54], [49, 56]])],
      ...ring(22, 17.5, 12, { cy: 24 }),
      ...ring(17.5, 15.6, 12, { cy: 24, inward: true, low: 0.05, high: 0.55 }),
      [0.42, path(Array.from({ length: 12 }, (_, i) => polar(15.6, 15 + i * 30, 32, 24)))],
      ...Array.from({ length: 4 }, (_, i) => spike(i * 90 - 90, 0, 13, 3.6, 32, 24)).flat(),
      ["lit", path([polar(3, 0, 32, 24), polar(3, 90, 32, 24), polar(3, 180, 32, 24), polar(3, 270, 32, 24)])],
    ],
  },
  book: {
    name: "Book",
    facets: [
      [0.9, path([[8, 14], [30, 18], [30, 52], [8, 48]])],
      [0.45, path([[56, 14], [34, 18], [34, 52], [56, 48]])],
      [0.25, path([[30, 18], [32, 20], [34, 18], [34, 52], [32, 55], [30, 52]])],
      [0.15, "M13 21L26 23.4L26 25.4L13 23ZM13 27L26 29.4L26 31.4L13 29Z"],
      [0.1, "M51 21L38 23.4L38 25.4L51 23ZM51 27L38 29.4L38 31.4L51 29Z"],
      ["lit", path([[30, 8], [34, 8], [34, 26], [32, 23], [30, 26]])],
    ],
  },
};

export const GLYPH_IDS = Object.keys(GLYPHS);
