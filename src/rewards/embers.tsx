import { useEffect, useRef } from "preact/hooks";
import { motion } from "@/app/look.ts";

/** Where embers start, as shares of the canvas, and how many. Delays are in seconds. */
export type Burst = { count: number; x: number; y: number; width: number; height?: number; delay?: number; rise?: number };

type Ember = { x: number; y: number; vx: number; vy: number; size: number; age: number; life: number; phase: number; sprite: number };

const MOST = 90;
const SPRITE = 32;

/** One soft point of light, drawn once and stamped many times. */
function sprite(color: string): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SPRITE;
  const context = canvas.getContext("2d")!;
  const glow = context.createRadialGradient(SPRITE / 2, SPRITE / 2, 0, SPRITE / 2, SPRITE / 2, SPRITE / 2);
  glow.addColorStop(0, "#fff");
  glow.addColorStop(0.16, color);
  glow.addColorStop(0.4, `color-mix(in srgb, ${color} 28%, transparent)`);
  glow.addColorStop(1, "transparent");
  context.fillStyle = glow;
  context.fillRect(0, 0, SPRITE, SPRITE);
  return canvas;
}

/** Runs until the last ember is out, which is under three seconds, and then stops for good. */
function burn(canvas: HTMLCanvasElement, bursts: Burst[]): () => void {
  const context = canvas.getContext("2d");
  if (!context) return () => {};
  const { clientWidth: width, clientHeight: height } = canvas;
  const ratio = Math.min(devicePixelRatio || 1, 2);
  canvas.width = width * ratio;
  canvas.height = height * ratio;
  context.scale(ratio, ratio);
  const style = getComputedStyle(canvas);
  const sprites = ["--lit-1", "--lit-2", "--lit-3"].map((name) => sprite(style.getPropertyValue(name).trim() || "#ecbd62"));

  const embers: Ember[] = [];
  for (const { count, x, y, width: across, height: tall = 0, delay = 0, rise = 90 } of bursts) {
    for (let i = 0; i < count && embers.length < MOST; i++) {
      embers.push({
        x: (x + (Math.random() - 0.5) * across) * width,
        y: (y + (Math.random() - 0.5) * tall) * height,
        vx: (Math.random() - 0.5) * 70,
        vy: -rise * (0.35 + Math.random() * 0.9),
        size: 5 + Math.random() ** 2 * 13,
        age: -delay - Math.random() * 0.35,
        life: 0.9 + Math.random() * 1.2,
        phase: Math.random() * 6.3,
        sprite: Math.floor(Math.random() * 3),
      });
    }
  }

  let last = performance.now();
  let frame = requestAnimationFrame(function step(now) {
    const passed = Math.min(0.05, (now - last) / 1000);
    last = now;
    context.globalCompositeOperation = "source-over";
    context.clearRect(0, 0, width, height);
    context.globalCompositeOperation = "lighter";
    let alive = false;
    for (const ember of embers) {
      ember.age += passed;
      if (ember.age >= ember.life) continue;
      alive = true;
      if (ember.age < 0) continue;
      ember.vx += Math.sin(ember.age * 5 + ember.phase) * 60 * passed;
      ember.vx *= 1 - 0.9 * passed;
      ember.x += ember.vx * passed;
      ember.y += ember.vy * passed;
      const share = ember.age / ember.life;
      const size = ember.size * (1 - share * 0.5);
      context.globalAlpha = share < 0.12 ? share / 0.12 : 1 - (share - 0.12) / 0.88;
      context.drawImage(sprites[ember.sprite]!, ember.x - size / 2, ember.y - size / 2, size, size);
    }
    if (alive) frame = requestAnimationFrame(step);
    else context.clearRect(0, 0, width, height);
  });
  return () => cancelAnimationFrame(frame);
}

export function Embers({ bursts }: { bursts: Burst[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const sparks = motion.value === "full";
  useEffect(() => (sparks ? burn(canvas.current!, bursts) : undefined), []);
  return sparks ? <canvas class="embers" ref={canvas} aria-hidden="true" /> : null;
}
