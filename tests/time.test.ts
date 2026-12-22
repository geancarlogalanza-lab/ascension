import { describe, expect, it } from "vitest";
import { addDays, addMonths, dayFrom, dayIn, dayNumber, daysInMonth, formatDay, formatRange, isDay, nextMidnight, startOfDay, weekday, weekOf } from "@/domain/time.ts";

describe("calendar days", () => {
  it("counts across months, years and leap days", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2027-03-01", -1)).toBe("2027-02-28");
    expect(dayFrom(dayNumber("2026-12-22"))).toBe("2026-12-22");
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(daysInMonth("2028-02")).toBe(29);
  });
  it("knows weekdays and week starts", () => {
    expect(weekday("2026-12-22")).toBe(2);
    expect(dayFrom(weekOf(dayNumber("2026-12-22"), 1))).toBe("2026-12-21");
    expect(dayFrom(weekOf(dayNumber("2026-12-20"), 1))).toBe("2026-12-14");
    expect(dayFrom(weekOf(dayNumber("2026-12-20"), 0))).toBe("2026-12-20");
  });
  it("rejects dates that do not exist", () => {
    expect(isDay("2026-02-30")).toBe(false);
    expect(isDay("2026-12-22")).toBe(true);
    expect(isDay("22/12/2026")).toBe(false);
  });
  it("reads well", () => {
    expect(formatDay("2026-12-22", "2026-12-22")).toBe("Today");
    expect(formatDay("2026-12-21", "2026-12-22")).toBe("Yesterday");
    expect(formatRange("2026-12-06", "2026-12-08", "2026-12-22")).toBe("Dec 6 to 8");
    expect(formatRange("2026-11-30", "2026-12-02", "2026-12-22")).toBe("Nov 30 to Dec 2");
  });
});

describe("midnight in Manila", () => {
  it("changes the date at 12:00 AM and not a second earlier", () => {
    expect(dayIn("2026-12-22T15:59:59.999Z", "Asia/Manila")).toBe("2026-12-22");
    expect(dayIn("2026-12-22T16:00:00.000Z", "Asia/Manila")).toBe("2026-12-23");
  });
  it("ignores the zone the device is in", () => {
    const evening = "2026-12-22T17:30:00.000Z";
    expect(dayIn(evening, "Asia/Manila")).toBe("2026-12-23");
    expect(dayIn(evening, "America/New_York")).toBe("2026-12-22");
    expect(dayIn(evening, "Pacific/Kiritimati")).toBe("2026-12-23");
  });
  it("finds the next one", () => {
    expect(new Date(nextMidnight(Date.parse("2026-12-22T15:59:58Z"), "Asia/Manila")).toISOString()).toBe("2026-12-22T16:00:00.000Z");
    expect(new Date(nextMidnight(Date.parse("2026-12-22T16:00:00Z"), "Asia/Manila")).toISOString()).toBe("2026-12-23T16:00:00.000Z");
  });
  it("starts days correctly where the clocks change", () => {
    expect(startOfDay("2026-12-22", "Asia/Manila")).toBe("2026-12-21T16:00:00.000Z");
    // New York is UTC-5 before 8 March 2026 and UTC-4 after it.
    expect(startOfDay("2026-03-08", "America/New_York")).toBe("2026-03-08T05:00:00.000Z");
    expect(startOfDay("2026-03-09", "America/New_York")).toBe("2026-03-09T04:00:00.000Z");
    expect(startOfDay("2026-11-02", "America/New_York")).toBe("2026-11-02T05:00:00.000Z");
  });
});
