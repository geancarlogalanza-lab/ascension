export const TAU = Math.PI * 2;

export type Point = [number, number];

export const clamp = (value: number, low = 0, high = 1): number => (value < low ? low : value > high ? high : value);
export const mix = (a: number, b: number, share: number): number => a + (b - a) * share;
export const between = (a: Point, b: Point, share: number): Point => [mix(a[0], b[0], share), mix(a[1], b[1], share)];
/** Starts and ends at rest. */
export const smooth = (share: number): number => share * share * (3 - 2 * share);

/** A slow, unhurried wander between -1 and 1 that never visibly repeats. */
export const drift = (time: number, seed: number): number =>
  Math.sin(time + seed * 1.7) * 0.5 + Math.sin(time * 0.43 + seed * 4.1) * 0.32 + Math.sin(time * 1.71 + seed * 2.3) * 0.18;

/* ------------------------------------------------------------------ colors, as [red, green, blue] */

export type Rgb = [number, number, number];

export function readColor(text: string): Rgb {
  const hex = text.trim().replace("#", "");
  const full = hex.length === 3 ? [...hex].map((digit) => digit + digit).join("") : hex;
  const value = Number.parseInt(full, 16);
  return Number.isNaN(value) ? [236, 189, 98] : [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}
export const blend = (a: Rgb, b: Rgb, share: number): Rgb => [mix(a[0], b[0], share), mix(a[1], b[1], share), mix(a[2], b[2], share)];
export const css = ([r, g, b]: Rgb, alpha = 1): string => `rgb(${r.toFixed(0)} ${g.toFixed(0)} ${b.toFixed(0)} / ${alpha.toFixed(3)})`;
