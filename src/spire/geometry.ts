/*
  The spire, as pure geometry.

  Every floor is the same shape scaled by RATIO towards one vanishing point. That is not only
  perspective: it means scaling the whole drawing by 1 / RATIO around that point lands floor n + 1
  exactly where floor n was. The climb after a level-up is one transform, with nothing to redraw.
*/

export const RATIO = 0.885;
export const WINDOWS = 10;

export type View = {
  width: number;
  height: number;
  /** Center line. */
  cx: number;
  /** Height of the vanishing point, usually above the frame. */
  vy: number;
  /** Where the foot of the current floor sits. */
  foot: number;
  /** Half the width of the tower, per unit of distance from the vanishing point. */
  spread: number;
};

type Point = readonly [number, number];

/** Half-width of the front face, as a share of the whole. This is what a regular octagon gives. */
const FRONT = 0.414;
/** How far the outer corners drop, which is what makes it read as seen from below. */
const DROP = 0.15;

const n = (value: number) => value.toFixed(1);
const at = ([x, y]: Point) => `${n(x)} ${n(y)}`;
const poly = (...points: Point[]) => `M${points.map(at).join("L")}Z`;

function ring(view: View, distance: number, scale = 1): [Point, Point, Point, Point] {
  const w = view.spread * distance * scale;
  const y = view.vy + distance;
  return [
    [view.cx - w, y + DROP * w],
    [view.cx - FRONT * w, y],
    [view.cx + FRONT * w, y],
    [view.cx + w, y + DROP * w],
  ];
}

const mix = (a: Point, b: Point, t: number): Point => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

export type Floor = {
  /** Floors above (+) or below (-) the current one. */
  offset: number;
  left: string;
  front: string;
  right: string;
  /** The ledge that caps the floor. */
  ledgeLeft: string;
  ledgeFront: string;
  ledgeRight: string;
  /** Shadow under the ledge. */
  under: string;
  /** Light catching the top of the ledge. */
  rim: string;
  windows: string[];
  /** Spikes along the ledge, only on floors where a rank begins. */
  spikes: string;
  /** Where a label can attach, on the right. */
  anchor: Point;
};

export function floorAt(view: View, offset: number, gate = false): Floor {
  const base = view.foot - view.vy;
  const bottom = base * RATIO ** offset;
  const top = bottom * RATIO;
  const height = bottom - top;

  const [a0, b0, c0, d0] = ring(view, bottom);
  const [a1, b1, c1, d1] = ring(view, top);

  const lip = gate ? 1.2 : 1.1;
  const depth = height * (gate ? 0.2 : 0.15);
  const [la0, lb0, lc0, ld0] = ring(view, top + depth, lip);
  const [la1, lb1, lc1, ld1] = ring(view, top, lip);
  const [ua, ub, uc, ud] = ring(view, top + depth + height * (gate ? 0.16 : 0.1));

  const faces: [Point, Point, Point, Point][] = [
    [a0, b0, b1, a1],
    [b0, c0, c1, b1],
    [c0, d0, d1, c1],
  ];
  const windows: string[] = [];
  [3, 4, 3].forEach((count, face) => {
    const [p, q, r, s] = faces[face]!;
    const on = (u: number, v: number): Point => mix(mix(p, q, u), mix(s, r, u), v);
    const margin = face === 1 ? 0.09 : 0.12;
    const pitch = (1 - margin * 2) / count;
    const half = pitch * 0.29;
    for (let i = 0; i < count; i++) {
      const mid = margin + pitch * (i + 0.5);
      const [v0, v1, v2] = [0.14, 0.46, gate ? 0.6 : 0.68];
      const bend = v1 + (v2 - v1) * 0.72;
      windows.push(
        `M${at(on(mid - half, v0))}L${at(on(mid - half, v1))}Q${at(on(mid - half, bend))} ${at(on(mid, v2))}` +
          `Q${at(on(mid + half, bend))} ${at(on(mid + half, v1))}L${at(on(mid + half, v0))}Z`,
      );
    }
  });

  let spikes = "";
  if (gate) {
    const tall = height * 0.62;
    const thin = height * 0.075;
    for (const [x, y] of [la1, lb1, lc1, ld1]) {
      spikes += poly([x - thin, y], [x - thin * 0.55, y - tall * 0.42], [x, y - tall], [x + thin * 0.55, y - tall * 0.42], [x + thin, y]);
    }
  }

  return {
    offset,
    left: poly(...faces[0]!),
    front: poly(...faces[1]!),
    right: poly(...faces[2]!),
    ledgeLeft: poly(la0, lb0, lb1, la1),
    ledgeFront: poly(lb0, lc0, lc1, lb1),
    ledgeRight: poly(lc0, ld0, ld1, lc1),
    under: poly(la0, lb0, lc0, ld0, ud, uc, ub, ua),
    rim: `M${at(la1)}L${at(lb1)}L${at(lc1)}L${at(ld1)}`,
    windows,
    spikes,
    anchor: ld1,
  };
}
