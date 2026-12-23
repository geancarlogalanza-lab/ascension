import type { Appearance, AuraColor } from "@/domain/avatar.ts";
import { Actor } from "./actor.ts";
import { noAura, paletteOf } from "./aura.ts";
import { readInk } from "./ink.ts";
import type { MoveName } from "./moves.ts";
import { Painter, type Frame, type View } from "./painter.ts";

/* Still pictures of the avatar for lists. One hidden painter draws them all, one after the other. */

export type Subject = Appearance & {
  move?: MoveName;
  /** Not reached yet: only the outline. */
  locked?: boolean;
  /** How much of its fire a move is shown with. In a small picture the pose has to be read first. */
  fire?: number;
  color: AuraColor;
  view: Pick<View, "tall" | "below" | "across" | "flip">;
};

/** How long the fire has been burning when the picture is taken, in thirtieths of a second. */
const BEATS = 50;

const canvas = document.createElement("canvas");
let painter: Painter | null = null;
let actor: Actor | null = null;

export function drawPicture(target: HTMLCanvasElement, { stage, growth, move, locked = false, fire = 1, color, view }: Subject): void {
  const { clientWidth: width, clientHeight: height } = target;
  const context = target.getContext("2d");
  if (!width || !height || !context) return;
  painter ??= new Painter(canvas);
  actor ??= new Actor();
  const { ink } = readInk(target);
  painter.resize({ ...view, width, height, ratio: Math.min(devicePixelRatio || 1, 2) });
  painter.clear();
  actor.time = 11 + stage;
  actor.become(stage, growth);
  actor.dye(paletteOf(color, ink.light));
  actor.aim(1, true);
  actor.freeze(move ?? null);
  const take = (one: Actor): Frame => {
    const frame = one.frame(ink);
    const { aura } = frame;
    return move ? { ...frame, aura: { ...aura, heat: aura.heat * fire, great: aura.great * 0.4 * fire, smoke: aura.smoke * fire, presence: 0, rays: 0, haze: 0 } } : frame;
  };
  if (locked) {
    const { look, ...frame } = actor.frame(ink);
    painter.draw({ ...frame, look: { ...look, crown: 0 }, aura: noAura(frame.aura.tones), pillar: 0, rose: 0, glory: 0 });
  } else {
    for (let i = 0; i < BEATS; i++) {
      actor.burn(1 / 30);
      painter.stoke(take(actor));
    }
    painter.portray(take(actor));
  }
  target.width = canvas.width;
  target.height = canvas.height;
  context.drawImage(canvas, 0, 0);
  if (!locked) return;
  const shade = context.createLinearGradient(0, 0, 0, target.height);
  const style = getComputedStyle(target);
  shade.addColorStop(0.1, style.getPropertyValue("--iron").trim());
  shade.addColorStop(1, style.getPropertyValue("--stone-2").trim());
  context.globalCompositeOperation = "source-in";
  context.fillStyle = shade;
  context.fillRect(0, 0, target.width, target.height);
}
