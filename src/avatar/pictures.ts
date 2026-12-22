import type { Appearance } from "@/domain/avatar.ts";
import { Actor } from "./actor.ts";
import { NO_AURA } from "./aura.ts";
import { readInk } from "./ink.ts";
import type { MoveName } from "./moves.ts";
import { Painter, type View } from "./painter.ts";

/* Still pictures of the avatar for lists. One hidden painter draws them all, one after the other. */

export type Subject = Appearance & {
  move?: MoveName;
  /** Not reached yet: only the outline. */
  locked?: boolean;
  aura?: boolean;
  view: Pick<View, "tall" | "below" | "across" | "flip">;
};

const canvas = document.createElement("canvas");
let painter: Painter | null = null;
let actor: Actor | null = null;

export function drawPicture(target: HTMLCanvasElement, { form, growth, move, locked = false, aura = false, view }: Subject): void {
  const { clientWidth: width, clientHeight: height } = target;
  const context = target.getContext("2d");
  if (!width || !height || !context) return;
  painter ??= new Painter(canvas);
  actor ??= new Actor();
  const { ink } = readInk(target);
  painter.resize({ ...view, width, height, ratio: Math.min(devicePixelRatio || 1, 2) });
  painter.clear();
  actor.time = 11 + form;
  actor.become(form, growth);
  actor.aim(1, true);
  actor.freeze(move ?? null);
  if (aura) {
    const { time } = actor;
    for (let i = 0; i < 56; i++) {
      actor.time = time + i / 30;
      painter.stoke(actor.frame(ink));
    }
  }
  const frame = actor.frame(ink);
  painter.draw(aura ? frame : { ...frame, aura: NO_AURA, form: { ...frame.form, crown: locked ? 0 : frame.form.crown } });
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
