import { signal } from "@preact/signals";
import { useEffect, useRef } from "preact/hooks";
import { settings } from "@/data/store.ts";
import type { Subject } from "./pictures.ts";
import { worn } from "./state.ts";

const artist = signal<typeof import("./pictures.ts") | null>(null);

/** One picture for every frame, so a page full of them never holds anything up. */
const jobs = new Set<() => void>();
let drawing = false;
function next(): void {
  const [job] = jobs;
  if (!job) {
    drawing = false;
    return;
  }
  jobs.delete(job);
  job();
  requestAnimationFrame(next);
}
function queue(job: () => void): () => void {
  jobs.add(job);
  if (!drawing) {
    drawing = true;
    requestAnimationFrame(next);
  }
  return () => jobs.delete(job);
}

/** The avatar in one pose, without motion. */
export function Picture(props: Omit<Subject, "color">) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const part = artist.value;
  const { light, stone } = settings.value.look;
  const { stage, growth, move, locked, fire } = props;
  const { color } = worn.value;
  useEffect(() => {
    if (!part) void import("./pictures.ts").then((loaded) => (artist.value = loaded), console.error);
  }, []);
  useEffect(() => (part ? queue(() => canvas.current && part.drawPicture(canvas.current, { ...props, color })) : undefined), [part, light, stone, color, stage, growth, move, locked, fire]);
  return <canvas class="picture" ref={canvas} aria-hidden="true" />;
}
