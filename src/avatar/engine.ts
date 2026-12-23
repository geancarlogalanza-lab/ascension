import { effect } from "@preact/signals";
import { keep, kept } from "@/app/keep.ts";
import { autoLight, motion } from "@/app/look.ts";
import { settings } from "@/data/store.ts";
import { EMOTES, type Appearance } from "@/domain/avatar.ts";
import { waiting } from "@/rewards/rehearse.ts";
import { sheetsOpen } from "@/ui/sheet.tsx";
import { Actor } from "./actor.ts";
import { paletteOf } from "./aura.ts";
import { happened, type Happening } from "./cues.ts";
import { readInk, type Ink } from "./ink.ts";
import type { MoveName, StanceName } from "./moves.ts";
import { Painter, type View } from "./painter.ts";
import { presence, reached, worn, type Presence } from "./state.ts";

/*
  There is one avatar, one canvas and one loop for the whole app. Pages only say where it may stand.
  The canvas moves to the most important place that is on the screen, so walking to another page
  never starts a second one, and the scarf keeps swinging on the way.

  The loop runs only while someone can see it: not under a dialog, not scrolled away, not in a
  hidden tab, and not after two minutes without a sign of the player.
*/

export type Slot = {
  element: HTMLElement;
  view: Pick<View, "tall" | "below" | "across" | "flip">;
  /** The reward screen lies over the page, so its place comes first. */
  layer: number;
};

const canvas = document.createElement("canvas");
canvas.className = "avatar-canvas";
canvas.setAttribute("aria-hidden", "true");
const painter = new Painter(canvas);
const actor = new Actor();

const slots: Slot[] = [];
let active: Slot | null = null;
let visible = false;
/** A sheet or the reward screen lies over the page. */
let behind = false;
const covered = () => behind && active?.layer === 0;
let ink: { ink: Ink; key: string } | null = null;

/* ------------------------------------------------------------------ how much it may cost */

/**
 * From everything to the least. The first steps help the graphics chip, with fewer points. The later
 * ones help the processor, with fewer pictures and fewer lines in them. Quick and calm are the
 * shortest times between two pictures, in milliseconds, and work is what one of them may take.
 */
const TIERS = [
  { ratio: 2, rich: true, plain: false, quick: 12, calm: 30, work: 11 },
  { ratio: 1.5, rich: true, plain: false, quick: 12, calm: 30, work: 11 },
  { ratio: 1.25, rich: false, plain: false, quick: 30, calm: 30, work: 14 },
  { ratio: 1, rich: false, plain: true, quick: 30, calm: 45, work: Infinity },
];
const LIGHT = 2;
/** A very large place gets softer lines instead of ever more points. */
const MOST_POINTS = 1_600_000;

/** What this device turned out to manage. It is tried again after a week, since a phone may just have been hot. */
const WEEK = 7 * 86_400_000;
function remembered(): number {
  const { tier = 0, at = 0 } = (kept("avatar") ?? {}) as { tier?: number; at?: number };
  return Date.now() - at < WEEK && TIERS[tier] ? tier : 0;
}
let measured = remembered();
/** What is used, which also depends on the settings. */
let tier = measured;

const ENOUGH = 40;
/** Frames that were drawn: how many, the time they took here, and the time until the next one. */
const drawn = { frames: 0, work: 0, gap: 0 };
/** Frames that were left out. They show the pace of the screen itself, which can be 30, 60 or 120 a second. */
const skipped = { frames: 0, gap: 0 };
/** The first frames after a pause say nothing about the rest. */
let warming = 0;
let slowInARow = 0;

/** Looks at the time since the previous frame, and takes something away when drawing holds the screen up. */
function judge(gap: number, work: number): void {
  if (gap > 250) return;
  if (warming > 0) {
    warming--;
    return;
  }
  if (!work) {
    skipped.frames++;
    skipped.gap += gap;
    return;
  }
  drawn.frames++;
  drawn.gap += gap;
  drawn.work += work;
  if (drawn.frames < ENOUGH) return;
  // A screen that never leaves a frame out may simply be saving power, so only our own work counts then.
  const pace = skipped.frames >= ENOUGH / 3 ? skipped.gap / skipped.frames : Infinity;
  const each = drawn.work / drawn.frames;
  const slow = each > TIERS[tier]!.work || drawn.gap / drawn.frames > Math.max(20, pace * 1.45);
  drawn.frames = drawn.work = drawn.gap = 0;
  if (skipped.frames > 600) skipped.frames = skipped.gap = 0;
  slowInARow = slow ? slowInARow + 1 : 0;
  // Far too slow is clear at once, and then fewer points would not be enough.
  const far = each > 16;
  if (slowInARow < (far ? 1 : 2) || settings.peek().avatar.effects === "full" || tier >= TIERS.length - 1) return;
  slowInARow = 0;
  measured = tier = far ? Math.max(tier + 1, LIGHT) : tier + 1;
  keep("avatar", { tier, at: Date.now() });
  fit();
}

/* ------------------------------------------------------------------ the loop */

const REST = 120_000;
/** The aura moves thirty times a second whatever the screen does. */
const BEAT = 1 / 30;
let running = 0;
let last = 0;
let previous = 0;
/** What the previous frame cost here. Zero if it was left out. */
let spent = 0;
let due = 0;
let touched = performance.now();

const canRun = () => active !== null && visible && !covered() && motion.peek() !== "still" && !document.hidden && performance.now() - touched < REST;

function tick(now: number): void {
  running = 0;
  if (!canRun()) return;
  running = requestAnimationFrame(tick);
  judge(now - previous, spent);
  previous = now;
  spent = 0;
  const { quick, calm } = TIERS[tier]!;
  if (now - last < (actor.quick ? quick : calm)) return;
  const passed = Math.min((now - last) / 1000, 0.1);
  last = now;
  const began = performance.now();
  actor.step(passed);
  due = Math.min(due + passed, BEAT * 3);
  const frame = actor.frame(ink!.ink);
  while (due >= BEAT) {
    due -= BEAT;
    painter.stoke(frame);
  }
  painter.draw(frame);
  spent = performance.now() - began || 0.01;
}

function wake(): void {
  if (running || !canRun()) return;
  last = previous = performance.now();
  spent = 0;
  warming = 20;
  answer();
  running = requestAnimationFrame(tick);
}

/** The move a still picture shows, so it survives a change of size or color. */
let posed: MoveName | null = null;
/** One finished picture. The aura gets a moment to rise first, without anyone watching. */
function still(name: MoveName | null = null, beats = 60): void {
  posed = name;
  if (!active || !ink) return;
  actor.freeze(name);
  painter.clear();
  for (let i = 0; i < beats; i++) {
    actor.burn(BEAT);
    painter.stoke(actor.frame(ink.ink));
  }
  painter.portray(actor.frame(ink.ink));
}

/* ------------------------------------------------------------------ where it stands */

function fit(): void {
  if (!active) return;
  const { element, view } = active;
  const [width, height] = [element.clientWidth, element.clientHeight];
  if (!width || !height) return;
  const { ratio, rich, plain } = TIERS[tier]!;
  painter.rich = rich;
  painter.plain = plain;
  painter.resize({ ...view, width, height, ratio: Math.min(devicePixelRatio || 1, ratio, Math.sqrt(MOST_POINTS / (width * height))) });
  if (motion.peek() === "still") still(posed);
  else if (ink) painter.draw(actor.frame(ink.ink));
}

/** The colors of the aura, which can be made from the light the player chose for the app. */
let colored = "";
function dye(): void {
  const { color } = worn.peek();
  const key = `${color} ${ink!.key}`;
  if (key === colored) return;
  colored = key;
  actor.dye(paletteOf(color, ink!.ink.light));
}

function recolor(): void {
  if (!active) return;
  const next = readInk(active.element);
  const before = colored;
  const same = next.key === ink?.key;
  if (!same) ink = next;
  dye();
  if (same && colored === before) return;
  if (motion.peek() === "still") still(posed);
  else if (!running) painter.draw(actor.frame(next.ink));
}

const watcher = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) if (target === active?.element) visible = isIntersecting;
  wake();
});
const ruler = new ResizeObserver((entries) => entries.some(({ target }) => target === active?.element) && fit());

function choose(): void {
  const next = slots.reduce<Slot | null>((best, slot) => (!best || slot.layer >= best.layer ? slot : best), null);
  if (next === active) return;
  const first = !ink;
  // What was celebrated on the reward screen ends there. The page gets the avatar at rest, free to answer.
  if (next && active && active.layer > next.layer) actor.settle();
  active = next;
  posed = null;
  if (!active) {
    canvas.remove();
    return;
  }
  active.element.append(canvas);
  visible = true;
  ink = readInk(active.element);
  dye();
  painter.clear();
  fit();
  if (motion.peek() !== "still") {
    // The first fire is already burning when the page appears.
    for (let i = 0; i < (first ? 45 : 14); i++) {
      actor.burn(BEAT);
      painter.stoke(actor.frame(ink.ink));
    }
    actor.flare(0.3);
    painter.draw(actor.frame(ink!.ink));
  }
  wake();
}

export function mount(slot: Slot): () => void {
  slots.push(slot);
  watcher.observe(slot.element);
  ruler.observe(slot.element);
  choose();
  return () => {
    watcher.unobserve(slot.element);
    ruler.unobserve(slot.element);
    slots.splice(slots.indexOf(slot), 1);
    choose();
  };
}

/* ------------------------------------------------------------------ what it does */

const ANSWERS: Record<Happening, MoveName> = { workout: "acknowledge", xp: "pulse", achievement: "triumph", milestone: "horizon", challenge: "answer" };
/** An answer that waited longer than this for a dialog to close would only confuse. */
const PATIENCE = 20_000;
let owed: { move: MoveName; at: number } | null = null;

function answer(): void {
  if (!owed || !active || covered()) return;
  const { move, at } = owed;
  owed = null;
  if (performance.now() - at < PATIENCE) actor.play(move, true);
}

/** A look that was reached, and waits a moment in case the reward screen wants to show it. */
let promised: { to: Appearance; timer: number } | null = null;
const cancel = () => {
  if (!promised) return;
  clearTimeout(promised.timer);
  promised = null;
};

/** Changes the look where everyone can see it, or at once when nobody can. Growing a little needs no ceremony. */
function wear({ stage, growth }: Appearance): void {
  cancel();
  const small = stage === actor.wearing.stage;
  actor.become(stage, growth, running > 0 && !small);
  if (motion.peek() === "still") still();
  else if (running && !small) actor.play("turn");
  else if (!running && ink) painter.draw(actor.frame(ink.ink));
}

let known: Presence | null = null;
effect(() => {
  const next = presence.value;
  const before = known;
  known = next;
  actor.mood = next.mood;
  actor.aim(next.share, !before || motion.peek() === "still");
  if (!before) {
    actor.become(next.stage, next.growth);
    actor.stand(next.stance as StanceName);
    actor.settle();
    return;
  }
  const { stage, growth } = actor.wearing;
  // While another level is only being looked at, what is true can wait.
  if (!previewing && (next.stage !== stage || next.growth !== growth)) {
    cancel();
    const grew = next.stage + next.growth > stage + growth;
    if (grew && motion.peek() !== "still") promised = { to: next, timer: window.setTimeout(() => wear(next), 1600) };
    else wear(next);
  }
  if (next.stance !== before.stance) actor.stand(next.stance as StanceName);
  if (before.mood === "dormant" && next.mood !== "dormant") owed = { move: "wake", at: performance.now() };
  if (motion.peek() === "still") still();
  queueMicrotask(recolor);
  if (running) answer();
  else wake();
});

effect(() => {
  const news = happened.value;
  if (!news.length) return;
  happened.value = [];
  const { what, at } = news.at(-1)!;
  // Standing up again is an answer of its own.
  if (owed?.move !== "wake") owed = { move: ANSWERS[what], at };
  if (running) answer();
});

/** A new level, on the reward screen. Everything about it happens inside one move. */
export function ascend(to: Appearance): void {
  cancel();
  // Rising to a new level is getting up as well. Once is enough.
  if (owed?.move === "wake") owed = null;
  const next = profileKeeps() ?? to;
  if (motion.peek() === "still") {
    actor.become(next.stage, next.growth);
    still("ascend");
    return;
  }
  actor.become(next.stage, next.growth, true);
  actor.play("ascend");
}
/** The player wears an earlier stage on purpose, so a new level does not change it. */
const profileKeeps = (): Appearance | null => (worn.peek().worn.stage < reached.peek().stage ? worn.peek().worn : null);

let previewing = false;
/** Shows the look of another level, until restore() is called. It follows a slider, so it changes at once. */
export function preview({ stage, growth }: Appearance): void {
  cancel();
  previewing = true;
  const { stage: before } = actor.wearing;
  touched = performance.now();
  actor.become(stage, growth);
  if (motion.peek() === "still") still();
  else {
    if (stage !== before) actor.flare(stage > before ? 0.9 : 0.4);
    if (!running && ink) painter.draw(actor.frame(ink.ink));
    wake();
  }
}

/** Back to what is true, after a preview or a level-up that was only a rehearsal. */
export function restore(): void {
  previewing = false;
  const { stage, growth } = presence.peek();
  if (promised) return;
  if (actor.wearing.stage !== stage || actor.wearing.growth !== growth) wear({ stage, growth });
  else if (motion.peek() === "still") still();
}

let lastEmote = "";
let held = 0;
/** Answers a tap, with the emote the player chose or another one every time. */
export function perform(id: string | null = worn.peek().emote): void {
  if (!id && actor.busy) return;
  const open = EMOTES.filter((emote) => emote.stage <= reached.peek().stage && emote.id !== lastEmote);
  const chosen = id ?? open[Math.floor(Math.random() * open.length)]!.id;
  lastEmote = chosen;
  touched = performance.now();
  if (motion.peek() === "still") {
    still(chosen as MoveName);
    clearTimeout(held);
    held = window.setTimeout(() => motion.peek() === "still" && still(), 6000);
  } else {
    actor.play(chosen as MoveName);
    wake();
  }
}

/** Someone points at it, and it looks back. */
export function notice(): void {
  if (!actor.idle || motion.peek() !== "full") return;
  actor.play("viewer");
}

/* ------------------------------------------------------------------ what it has to follow */

effect(() => {
  behind = sheetsOpen.value || waiting.value.some(({ show }) => show.climb || show.spoils.length > 0);
  wake();
});
effect(() => {
  const { effects } = settings.value.avatar;
  const light = effects === "light" || (effects === "auto" && autoLight);
  actor.lively = motion.value === "full";
  actor.sparkling = motion.value === "full" && !light;
  tier = light ? Math.max(measured, LIGHT) : effects === "full" ? 0 : measured;
  fit();
  wake();
});
effect(() => {
  void settings.value.look;
  // The page changes its colors in an effect of its own.
  requestAnimationFrame(recolor);
});

const sign = () => {
  touched = performance.now();
  wake();
};
for (const type of ["pointerdown", "pointermove", "keydown", "wheel", "scroll", "focus"]) addEventListener(type, sign, { passive: true, capture: true });
document.addEventListener("visibilitychange", sign);
