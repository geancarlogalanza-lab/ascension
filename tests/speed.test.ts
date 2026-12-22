import { expect, it } from "vitest";
import { settle } from "@/domain/derive.ts";
import { buildFeed } from "@/domain/feed.ts";
import { addDays } from "@/domain/time.ts";
import { at, entry, on, player, workout } from "./build.ts";

it("stays quick with ten years of detailed workouts", () => {
  const exercises = Array.from({ length: 30 }, (_, i) => `x${i}`);
  const workouts = Array.from({ length: 2000 }, (_, i) =>
    workout(
      addDays("2017-01-01", Math.floor(i * 1.8)),
      Array.from({ length: 6 }, (_, j) => entry(exercises[(i + j * 5) % 30]!, Array.from({ length: 4 }, (_, k) => [40 + (i % 97) * 0.5 + k, 8 - k] as [number, number]))),
    ),
  );
  const today = "2026-12-22";
  const base = player("2017-01-01");
  base.settings.achievements.on = true;
  const { sources } = settle({ ...base, workouts }, at(today));

  const start = performance.now();
  const next = { ...sources, workouts: [...sources.workouts, workout(today)] };
  const settled = settle(next, at(today));
  const derived = on(settled.sources, today);
  void derived.progress.total;
  void derived.streaks.longest;
  const save = performance.now() - start;
  const feedStart = performance.now();
  const feed = buildFeed(derived);
  const feedTime = performance.now() - feedStart;
  const cachedStart = performance.now();
  for (let i = 0; i < 1000; i++) void on(settled.sources, today).progress.total;
  const cached = (performance.now() - cachedStart) / 1000;
  console.log(`one save: ${save.toFixed(1)} ms, feed: ${feedTime.toFixed(1)} ms (${feed.length} items), unchanged read: ${cached.toFixed(4)} ms`);
  expect(save).toBeLessThan(150);
  expect(cached).toBeLessThan(0.2);
});
