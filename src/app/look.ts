import { computed, effect, signal } from "@preact/signals";
import { settings } from "@/data/store.ts";

export const LIGHTS = [
  { id: "gold", name: "Gold" },
  { id: "silver", name: "Silver" },
  { id: "bronze", name: "Bronze" },
  { id: "ember", name: "Ember" },
  { id: "verdigris", name: "Verdigris" },
  { id: "dusk", name: "Dusk" },
];
export const STONES = [
  { id: "basalt", name: "Basalt", ground: "#0b0c0e" },
  { id: "umber", name: "Umber", ground: "#0d0b0a" },
  { id: "void", name: "Void", ground: "#000000" },
];

const query = matchMedia("(prefers-reduced-motion: reduce)");
const reduced = signal(query.matches);
query.addEventListener("change", (event) => (reduced.value = event.matches));

const device = navigator as Navigator & { deviceMemory?: number };
/** Few cores and little memory. Sparkles are the first thing to go. */
const modest = (device.hardwareConcurrency ?? 8) <= 4 && (device.deviceMemory ?? 8) <= 4;
/** The avatar starts with lighter effects on such a device. Elsewhere it finds out by itself. */
export const autoLight = modest;

export type Motion = "full" | "calm" | "still";

export const motion = computed<Motion>(() => {
  const chosen = settings.value.look.motion;
  return chosen !== "auto" ? chosen : reduced.value ? "still" : modest ? "calm" : "full";
});
/** Why "auto" landed where it did, for the settings page. */
export const autoReason = computed(() => (reduced.value ? "Your device asks for less motion, so it is off." : modest ? "This device has modest hardware, so sparks are off." : "This device can handle all of it."));

export function applyLook(): void {
  const root = document.documentElement;
  effect(() => {
    const { look } = settings.value;
    const stone = STONES.find((one) => one.id === look.stone) ?? STONES[0]!;
    root.dataset.light = (LIGHTS.find((one) => one.id === look.light) ?? LIGHTS[0]!).id;
    root.dataset.stone = stone.id;
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", stone.ground);
  });
  effect(() => {
    root.dataset.motion = motion.value;
  });
}
