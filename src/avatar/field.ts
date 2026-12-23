import { blend, clamp, type Rgb } from "./math.ts";

/*
  The aura as heat on a small grid. Every step moves the heat up, lets it wander and cool, and the
  body adds new heat wherever it is, so a moving hand leaves a trail without any extra work. The
  grid is only about a hundred cells wide. The graphics chip makes sharp flames of it, see
  flames.ts. Where it cannot, the browser enlarges the grid itself, and the fire is a soft one.
*/

export type Flow = {
  /** Cells the heat climbs in one step. */
  rise: number;
  /** How far it sways, and how fine that sway is. */
  sway: number;
  grain: number;
  /** Heat lost in one step. Little of it makes tall flames. */
  loss: number;
};

/** Cells over which the flames fade out towards the edge of the picture, so they never end in a line. */
const EDGE = 12;
const STRETCH = 0.4;
const WAVE = 1024;
const wave = new Float32Array(WAVE);
for (let i = 0; i < WAVE; i++) wave[i] = Math.sin((i / WAVE) * Math.PI * 2);
const sine = (turns: number): number => wave[((turns * WAVE) | 0) & (WAVE - 1)]!;

export class Field {
  readonly canvas = document.createElement("canvas");
  private readonly context: CanvasRenderingContext2D;
  private readonly image: ImageData;
  private readonly pixels: Uint32Array;
  private readonly tones = new Uint32Array(256);
  private heat: Float32Array;
  private next: Float32Array;
  /** The part of the grid that holds any heat. Everything outside it costs nothing. */
  private left: number;
  private right = 0;
  private top: number;
  private painted = false;
  private readonly fade: Float32Array;

  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.canvas.width = width;
    this.canvas.height = height;
    this.context = this.canvas.getContext("2d")!;
    this.image = this.context.createImageData(width, height);
    this.pixels = new Uint32Array(this.image.data.buffer);
    this.heat = new Float32Array(width * height);
    this.next = new Float32Array(width * height);
    this.left = width;
    this.top = height;
    this.fade = Float32Array.from({ length: width }, (_, x) => clamp((Math.min(x, width - 1 - x) + 0.5) / EDGE));
  }

  /** Cool heat is dark light, hot heat is bright. Faint steps in between keep the shape of the flames. */
  dye([low, middle, high]: [Rgb, Rgb, Rgb], solid: number): void {
    for (let i = 0; i < 256; i++) {
      const heat = i / 255;
      const stepped = clamp(heat + Math.sin(heat * Math.PI * 8) * 0.035);
      const [r, g, b] = stepped < 0.42 ? blend(blend(low, middle, 0.4), middle, stepped / 0.42) : blend(middle, high, (stepped - 0.42) / 0.58);
      const alpha = clamp((stepped - 0.02) / 0.6) ** 0.95 * solid;
      this.tones[i] = (Math.round(alpha * 255) << 24) | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r);
    }
    this.painted = false;
  }

  /** Where the flames are, in cells. Null when there are none. */
  get bounds(): { x: number; y: number; width: number; height: number } | null {
    const [left, right, top] = [Math.max(0, this.left - 1), Math.min(this.width, this.right + 1), Math.max(0, this.top - 1)];
    return right > left && this.height > top ? { x: left, y: top, width: right - left, height: this.height - top } : null;
  }

  clear(): void {
    this.heat.fill(0);
    this.left = this.width;
    this.right = 0;
    this.top = this.height;
    this.painted = false;
  }

  step(time: number, { rise, sway, grain, loss }: Flow): void {
    const { width, height, heat, next } = this;
    next.fill(0);
    this.painted = false;
    const wander = Math.ceil(sway * 2.6) + 1;
    const [first, last] = [Math.max(0, this.left - wander), Math.min(width, this.right + wander)];
    let [left, right, top] = [width, 0, height];
    for (let y = Math.max(0, this.top - Math.ceil(rise) - 1); y < height; y++) {
      const from = y + rise;
      const y0 = Math.min(height - 1, from | 0);
      const y1 = Math.min(height - 1, y0 + 1);
      const fy = from - y0;
      const row = y * width;
      // Slower change along the height than across it, so flames are long and not round.
      const climb = y * grain * STRETCH + time * 0.5;
      const wide = sine(climb * 0.6 - time * 0.2) * sway * 0.9;
      for (let x = first; x < last; x++) {
        const curl = sine(x * grain + climb + time * 0.13) + sine(x * grain * 0.43 - climb * 1.3 + time * 0.9) * 0.7;
        const sx = x + curl * sway + wide;
        if (sx < 0 || sx > width - 1.01) continue;
        const x0 = sx | 0;
        const fx = sx - x0;
        const a = heat[y0 * width + x0]! * (1 - fx) + heat[y0 * width + x0 + 1]! * fx;
        const b = heat[y1 * width + x0]! * (1 - fx) + heat[y1 * width + x0 + 1]! * fx;
        const cooling = loss * (1 + 0.6 * sine(x * grain * 2.3 + climb * 1.4) + 0.35 * sine(x * grain * 5.1 - climb * 0.9 - time * 0.2));
        const rest = (a * (1 - fy) + b * fy) * 0.985 - cooling;
        if (rest <= 0.002) continue;
        next[row + x] = rest;
        if (x < left) left = x;
        if (x >= right) right = x + 1;
        if (y < top) top = y;
      }
    }
    this.heat = next;
    this.next = heat;
    this.left = left;
    this.right = right;
    this.top = top;
  }

  /** Whether anything burns at all. */
  get cold(): boolean {
    return this.bounds === null;
  }

  /** Keeps a soft round spot at least this hot. */
  hold(x: number, y: number, radius: number, much: number): void {
    const { width, height, heat } = this;
    const left = Math.max(0, Math.ceil(x - radius));
    const right = Math.min(width - 1, Math.floor(x + radius));
    const top = Math.max(0, Math.ceil(y - radius));
    const bottom = Math.min(height - 1, Math.floor(y + radius));
    const area = radius * radius;
    if (left > right || top > bottom) return;
    this.left = Math.min(this.left, left);
    this.right = Math.max(this.right, right + 1);
    this.top = Math.min(this.top, top);
    for (let row = top; row <= bottom; row++) {
      for (let column = left; column <= right; column++) {
        const away = ((column - x) ** 2 + (row - y) ** 2) / area;
        if (away >= 1) continue;
        const i = row * width + column;
        const wanted = Math.min(1, much * (1 - away * away));
        if (wanted > heat[i]!) heat[i]! += (wanted - heat[i]!) * 0.5;
      }
    }
  }

  /** The heat as bytes, for the graphics chip. */
  read(into: Uint8Array): void {
    const { heat } = this;
    for (let i = 0; i < heat.length; i++) into[i] = heat[i]! * 255;
  }

  paint(): HTMLCanvasElement {
    if (this.painted) return this.canvas;
    this.painted = true;
    const { heat, pixels, tones, bounds, width, fade } = this;
    pixels.fill(0);
    if (bounds) {
      for (let y = bounds.y; y < this.height; y++) {
        const strength = 255 * clamp((y + 0.5) / EDGE);
        const row = y * width;
        for (let x = bounds.x, end = x + bounds.width; x < end; x++) pixels[row + x] = tones[(heat[row + x]! * fade[x]! * strength) | 0]!;
      }
    }
    this.context.putImageData(this.image, 0, 0);
    return this.canvas;
  }
}
