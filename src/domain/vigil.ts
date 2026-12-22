import type { Derived } from "./derive.ts";
import type { Lapse, Vigil } from "./inactivity.ts";
import { addDays, daysBetween, formatDay, formatRange, formatShort } from "./time.ts";
import type { Day, InactivityRule, Settings } from "./types";
import { count, integer, list, streakUnit } from "./words.ts";

/** What a penalty does, in the player's words. Parts that depend on a mechanic that is off are left out. */
export function penaltyEffects(rule: InactivityRule, settings: Settings): string[] {
  const effects: string[] = [];
  if (rule.xp.on && settings.xp.on) {
    const more = rule.xp.perExtraDay ? `, then ${rule.xp.perExtraDay} more for each day after` : "";
    effects.push(`you lose up to ${rule.xp.amount} XP${more}`);
  }
  if (rule.freeze.on && settings.xp.on) effects.push(`new XP is held until you train on ${count(rule.freeze.days, "day", "days")}`);
  if (rule.streak.on && settings.streak.on) effects.push("your streak starts over");
  if (rule.dormant.on) effects.push("your spire goes dim");
  return effects;
}

export const lapseDays = (lapse: Lapse): Day[] => [...lapse.days, ...lapse.extra];

/** "Dec 6 to 8". Recovery days inside the gap are part of the range, but they are never counted. */
export const lapseRange = (lapse: Lapse, today: Day): string => {
  const days = lapseDays(lapse);
  return formatRange(days[0]!, days[days.length - 1]!, today);
};

/** "today", "yesterday" or "on Fri, Dec 11" */
const started = (day: Day, today: Day): string => (daysBetween(day, today) > 1 ? `on ${formatDay(day, today)}` : formatDay(day, today).toLowerCase());

const sentence = (text: string) => `${text[0]!.toUpperCase()}${text.slice(1)}.`;

/** The state of the inactivity rule today, and what comes next. */
export function describeVigil(vigil: Vigil, rule: InactivityRule, settings: Settings, today: Day): { title: string; detail: string } {
  const { counted, dueOn } = vigil;
  const effects = penaltyEffects(rule, settings);
  const due = dueOn && (daysBetween(today, dueOn) === 1 ? "at midnight" : `on ${formatDay(dueOn, today)}`);
  const next = due ? `Without a workout or a recovery day, the penalty starts ${due}.` : "";
  switch (vigil.state) {
    case "trained":
      return { title: "You trained today", detail: next };
    case "recovery":
      return { title: "Today is a recovery day", detail: `It does not count as inactive.${next ? ` ${next}` : ""}` };
    case "warning":
      return {
        title: `${count(counted.length, "day", "days")} without a workout`,
        detail: `${next} ${effects.length ? sentence(list(effects)) : ""}`.trim(),
      };
    case "lapsed": {
      const { lapse } = vigil;
      return {
        title: `${count(counted.length, "day", "days")} without a workout`,
        detail: `The penalty started ${lapse ? started(lapse.startsOn, today) : ""}. Your next workout ends it.`,
      };
    }
    default:
      return { title: counted.length ? `${count(counted.length, "day", "days")} without a workout` : "No inactive days", detail: next };
  }
}

/** The days shown as windows: the inactive ones so far, then today and what is left. */
export function vigilDays(vigil: Vigil, today: Day): { day: Day; state: "out" | "today" | "lit" }[] {
  const shown: { day: Day; state: "out" | "today" | "lit" }[] = vigil.counted.slice(-vigil.threshold).map((day) => ({ day, state: "out" }));
  let day = today;
  while (shown.length < vigil.threshold) {
    shown.push({ day, state: day === today && vigil.state !== "trained" && vigil.state !== "recovery" ? "today" : "lit" });
    day = addDays(day, 1);
  }
  return shown;
}

/** What a penalty really did, which can be less than the rule allows. */
export function lapseEffects(lapse: Lapse, derived: Derived): string[] {
  const { sources, progress, streaks, today } = derived;
  const { settings } = sources;
  const { rule } = lapse;
  const lines: string[] = [];
  if (settings.xp.on && rule.xp.on) {
    const taken = progress.entries.reduce((sum, entry) => (entry.kind === "penalty" && entry.ref === lapse.key ? sum - entry.applied : sum), 0);
    lines.push(taken > 0 ? `${integer(taken)} XP was taken.` : "No XP was taken, because that level had no progress to lose yet.");
  }
  if (settings.xp.on && rule.freeze.on) {
    const thaw = progress.entries.find((entry) => entry.kind === "thaw" && entry.day >= lapse.startsOn);
    lines.push(thaw ? `New XP was held until ${formatShort(thaw.day, today)}.` : "New XP is held until the freeze lifts.");
  }
  if (settings.streak.on && rule.streak.on) {
    const ended = streaks.all.find((streak) => streak.endedBy === "penalty" && streak.from <= lapse.lastActive && streak.to >= lapse.lastActive);
    if (ended) lines.push(`A streak of ${ended.length} ${streakUnit(settings, ended.length)} ended.`);
  }
  if (rule.dormant.on) lines.push(lapse.endedOn ? `Your spire was dim until ${formatShort(lapse.endedOn, today)}.` : "Your spire is dim until you train again.");
  return lines.length ? lines : ["It had no effect, because every kind of penalty was off."];
}

/** The rule itself, one line per stage. */
export function describeRule(rule: InactivityRule, settings: Settings): { days: string; what: string }[] {
  const { threshold } = rule;
  const effects = penaltyEffects(rule, settings);
  const quiet = threshold - 2;
  return [
    ...(quiet > 0 ? [{ days: quiet === 1 ? "Day 1" : `Days 1 to ${quiet}`, what: "Nothing happens." }] : []),
    { days: `Day ${threshold - 1}`, what: "You see a warning when you open the app." },
    { days: `Day ${threshold}`, what: `The penalty starts when this day is over. ${effects.length ? sentence(list(effects)) : "You have not chosen any effect, so it is only noted here."}` },
  ];
}
