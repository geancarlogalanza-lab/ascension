import { describe, expect, it } from "vitest";
import { estimateMax, indexTraining } from "@/domain/training.ts";
import { summarizeSets } from "@/domain/words.ts";
import { at, entry, on, player, workout } from "./build.ts";

const records = (...workouts: ReturnType<typeof workout>[]) => indexTraining(workouts).records.map(({ day, kind }) => `${day} ${kind}`);

describe("personal records", () => {
  it("treats the first time as a starting point, not a record", () => {
    expect(records(workout("2026-12-01", [entry("bench", [[60, 8]])]))).toEqual([]);
  });
  it("counts a heavier weight, or more reps at the same weight", () => {
    expect(
      records(
        workout("2026-12-01", [entry("bench", [[60, 8]])]),
        workout("2026-12-03", [entry("bench", [[60, 9]])]),
        workout("2026-12-05", [entry("bench", [[62.5, 5]])]),
        workout("2026-12-07", [entry("bench", [[60, 12]])]),
      ),
    ).toEqual(["2026-12-03 reps", "2026-12-05 weight"]);
  });
  it("counts reps when there is no weight", () => {
    expect(records(workout("2026-12-01", [entry("pullup", [[null, 8]])]), workout("2026-12-02", [entry("pullup", [[null, 10], [null, 6]])]))).toEqual(["2026-12-02 reps"]);
  });
  it("does not turn a forgotten weight into a record", () => {
    expect(records(workout("2026-12-01", [entry("bench", [[null, 8]])]), workout("2026-12-02", [entry("bench", [[60, 8]])]))).toEqual([]);
  });
  it("ignores missed lifts", () => {
    expect(records(workout("2026-12-01", [entry("squat", [[100, 5]])]), workout("2026-12-02", [entry("squat", [[140, 0]])]))).toEqual([]);
  });
  it("compares pounds with kilos", () => {
    expect(records(workout("2026-12-01", [entry("squat", [[100, 5]])]), workout("2026-12-02", [entry("squat", [[220, 5]], "lb")]))).toEqual([]);
    expect(records(workout("2026-12-01", [entry("squat", [[100, 5]])]), workout("2026-12-02", [entry("squat", [[225, 5]], "lb")]))).toEqual(["2026-12-02 weight"]);
  });
  it("gives one record per exercise and workout", () => {
    expect(
      records(
        workout("2026-12-01", [entry("bench", [[60, 8]]), entry("row", [[50, 8]])]),
        workout("2026-12-02", [entry("bench", [[65, 8], [70, 5]]), entry("bench", [[72.5, 3]]), entry("row", [[55, 8]])]),
      ),
    ).toHaveLength(2);
  });
  it("goes by the training date, not by when it was typed in", () => {
    const later = workout("2026-12-10", [entry("bench", [[60, 8]])]);
    const older = workout("2026-12-01", [entry("bench", [[50, 8]])], { createdAt: at("2026-12-11") });
    expect(records(later, older)).toEqual(["2026-12-10 weight"]);
  });
});

describe("estimates", () => {
  it("only come from complete sets in a sensible range", () => {
    expect(estimateMax(100, 5)).toBeCloseTo(116.67, 1);
    expect(estimateMax(100, 1)).toBe(100);
    expect(estimateMax(100, null)).toBeNull();
    expect(estimateMax(40, 25)).toBeNull();
    expect(estimateMax(0, 10)).toBeNull();
  });
});

describe("reading a workout back", () => {
  it("is short when the weight stays the same", () => {
    expect(summarizeSets(entry("x", [[60, 8], [60, 8], [60, 7]]))).toBe("60 kg x 8, 8, 7");
    expect(summarizeSets(entry("x", [[60, 8], [65, 5]]))).toBe("60 kg x 8, then 65 kg x 5");
    expect(summarizeSets(entry("x", [[null, 12], [null, 10]]))).toBe("12, 10 reps");
    expect(summarizeSets(entry("x", [[135, null]], "lb"))).toBe("135 lb");
    expect(summarizeSets(entry("x", []))).toBe("");
  });
});

it("notices exercises that are new since the first detailed workout", () => {
  const sources = player("2026-12-01", {
    workouts: [
      workout("2026-12-01"),
      workout("2026-12-02", [entry("bench", [[60, 8]]), entry("row", [[50, 8]])]),
      workout("2026-12-03", [entry("bench", [[60, 8]]), entry("dip", [[null, 8]])]),
    ],
  });
  expect(on(sources, "2026-12-03").training.learned).toEqual([{ exerciseId: "dip", day: "2026-12-03" }]);
});
