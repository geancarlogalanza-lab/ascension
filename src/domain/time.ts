import type { Day, Instant } from "./types";

export const HOME_ZONE = "Asia/Manila";

const DAY_MS = 86_400_000;

/* ------------------------------------------------------------------ calendar days */
/* Days are plain dates. No clock and no time zone is involved, so nothing here can drift. */

/** Days since 1970-01-01. Loops over long histories use these instead of text. */
export function dayNumber(day: Day): number {
  return Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) / DAY_MS;
}

export function dayFrom(number: number): Day {
  return new Date(number * DAY_MS).toISOString().slice(0, 10);
}

export const addDays = (day: Day, count: number): Day => dayFrom(dayNumber(day) + count);

export const daysBetween = (from: Day, to: Day): number => dayNumber(to) - dayNumber(from);

export function isDay(value: unknown): value is Day {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && dayFrom(dayNumber(value)) === value;
}

/** 0 is Sunday. 1970-01-01 was a Thursday. */
export const weekday = (day: Day): number => (((dayNumber(day) + 4) % 7) + 7) % 7;

/** First day of the week a day falls in, as a day number. */
export function weekOf(number: number, weekStart: 0 | 1): number {
  const weekdayOf = (((number + 4) % 7) + 7) % 7;
  return number - ((weekdayOf - weekStart + 7) % 7);
}

export const monthOf = (day: Day): string => day.slice(0, 7);

export function addMonths(month: string, count: number): string {
  const index = +month.slice(0, 4) * 12 + (+month.slice(5, 7) - 1) + count;
  return `${String(Math.floor(index / 12)).padStart(4, "0")}-${String((index % 12) + 1).padStart(2, "0")}`;
}

export const daysInMonth = (month: string): number => new Date(Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0)).getUTCDate();

/* ------------------------------------------------------------------ the clock */

const clocks = new Map<string, Intl.DateTimeFormat>();

function clock(timeZone: string): Intl.DateTimeFormat {
  let format = clocks.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    clocks.set(timeZone, format);
  }
  return format;
}

/** What a wall clock in that zone reads, written as if it were UTC. */
function wallClock(at: number, timeZone: string): number {
  const part: Record<string, number> = {};
  for (const { type, value } of clock(timeZone).formatToParts(at)) part[type] = +value;
  return Date.UTC(part.year!, part.month! - 1, part.day!, part.hour!, part.minute!, part.second!);
}

/** The calendar date it is, in that zone, at that moment. The device's own zone plays no part. */
export function dayIn(at: Date | Instant | number, timeZone: string): Day {
  const ms = typeof at === "number" ? at : new Date(at).getTime();
  return new Date(wallClock(ms, timeZone)).toISOString().slice(0, 10);
}

/** The moment a day begins in that zone. */
export function startOfDay(day: Day, timeZone: string): Instant {
  const target = dayNumber(day) * DAY_MS;
  let at = target;
  // The offset can differ on either side of a clock change, so settle it in two passes.
  for (let pass = 0; pass < 2; pass++) at = target - (wallClock(at, timeZone) - at);
  return new Date(at).toISOString();
}

export const nextMidnight = (now: number, timeZone: string): number =>
  Date.parse(startOfDay(addDays(dayIn(now, timeZone), 1), timeZone));

export function isTimeZone(value: unknown): value is string {
  if (typeof value !== "string" || !value) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ words */

const dateFormat = (options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { ...options, timeZone: "UTC" });
const asDate = (day: Day) => new Date(dayNumber(day) * DAY_MS);

const short = dateFormat({ month: "short", day: "numeric" });
const shortYear = dateFormat({ month: "short", day: "numeric", year: "numeric" });
const withWeekday = dateFormat({ weekday: "short", month: "short", day: "numeric" });
const long = dateFormat({ weekday: "long", month: "long", day: "numeric" });
const longMonth = dateFormat({ month: "long", year: "numeric" });
const shortMonth = dateFormat({ month: "short" });
const weekdayName = dateFormat({ weekday: "long" });
const weekdayShort = dateFormat({ weekday: "short" });

export const formatMonth = (month: string): string => longMonth.format(asDate(`${month}-01`));
export const formatMonthShort = (month: string): string => shortMonth.format(asDate(`${month}-01`));
export const formatWeekday = (day: Day): string => weekdayName.format(asDate(day));
export const formatWeekdayShort = (day: Day): string => weekdayShort.format(asDate(day));
export const formatDate = (day: Day): string => shortYear.format(asDate(day));
export const formatLong = (day: Day): string => long.format(asDate(day));

/** "Today", "Yesterday", "Tue, Dec 1", or with the year when it is another one. */
export function formatDay(day: Day, today: Day): string {
  const ago = daysBetween(day, today);
  if (ago === 0) return "Today";
  if (ago === 1) return "Yesterday";
  if (ago === -1) return "Tomorrow";
  return day.slice(0, 4) === today.slice(0, 4) ? withWeekday.format(asDate(day)) : shortYear.format(asDate(day));
}

/** "Dec 1" or "Dec 1, 2025". */
export const formatShort = (day: Day, today: Day): string =>
  (day.slice(0, 4) === today.slice(0, 4) ? short : shortYear).format(asDate(day));

/** "Dec 6 to 8", "Dec 30 to Jan 2". */
export function formatRange(from: Day, to: Day, today: Day): string {
  if (from === to) return formatShort(from, today);
  if (monthOf(from) === monthOf(to) && from.slice(0, 4) === today.slice(0, 4)) return `${short.format(asDate(from))} to ${+to.slice(8)}`;
  return `${formatShort(from, today)} to ${formatShort(to, today)}`;
}

const times = new Map<string, Intl.DateTimeFormat>();

export function formatTime(at: Instant, timeZone: string): string {
  let format = times.get(timeZone);
  if (!format) times.set(timeZone, (format = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit" })));
  return format.format(new Date(at));
}
