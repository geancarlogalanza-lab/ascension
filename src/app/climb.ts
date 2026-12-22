import { computed } from "@preact/signals";
import { inactivity, progress, settings, training } from "@/data/store.ts";

/** What the spire shows. With XP switched off, every window is simply a workout. */
export const climb = computed(() => {
  if (settings.value.xp.on) {
    const { level, into, need } = progress.value;
    return { level, share: into / need };
  }
  const workouts = training.value.workouts.length;
  return { level: Math.floor(workouts / 10) + 1, share: (workouts % 10) / 10 };
});

/** Changes the light of everything about the player, while a penalty with a visible side runs. */
export const mood = computed<"frozen" | "dormant" | undefined>(() => {
  const { state, lapse } = inactivity.value.now;
  if (settings.value.xp.on && progress.value.frozen) return "frozen";
  return state === "lapsed" && lapse?.rule.dormant.on ? "dormant" : undefined;
});
