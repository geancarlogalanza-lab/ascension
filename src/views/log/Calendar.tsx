import { signal } from "@preact/signals";
import { useMemo, useRef } from "preact/hooks";
import { derived, settings, today, training } from "@/data/store.ts";
import { addDays, addMonths, dayNumber, daysInMonth, formatDate, formatMonth, formatWeekdayShort, formatWeekday, monthOf, weekday } from "@/domain/time.ts";
import type { Day } from "@/domain/types.ts";
import { count, list } from "@/domain/words.ts";
import { Arch } from "@/ui/Arch.tsx";
import { Icon } from "@/ui/Icon.tsx";
import { openDay } from "./Day.tsx";

/** Follows today until the player looks at another month. */
const chosen = signal<string | null>(null);

/**
 * A month as a wall of windows. Training lights one, a recovery day tints one, and every other day
 * is simply a day. Nothing here is ever called missed.
 */
export function Calendar() {
  const now = today.value;
  const month = chosen.value ?? monthOf(now);
  const { weekStart } = settings.value;
  const { byDay } = training.value;
  const { recovery } = derived.value;
  const grid = useRef<HTMLDivElement>(null);

  const first: Day = `${month}-01`;
  const blanks = (weekday(first) - weekStart + 7) % 7;
  const length = daysInMonth(month);
  const days = Array.from({ length }, (_, i) => addDays(first, i));
  const names = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays("2024-01-07", i + weekStart)), [weekStart]);

  const trained = days.filter((day) => byDay.has(dayNumber(day))).length;
  const rested = days.filter((day) => recovery.has(dayNumber(day)) && !byDay.has(dayNumber(day))).length;
  const move = (by: number) => (chosen.value = addMonths(month, by));

  const walk = (event: KeyboardEvent, day: Day) => {
    const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[event.key];
    if (!by) return;
    event.preventDefault();
    const next = addDays(day, by);
    const focus = () => grid.current?.querySelector<HTMLElement>(`[data-day="${next}"]`)?.focus();
    if (monthOf(next) === month) return focus();
    chosen.value = monthOf(next);
    requestAnimationFrame(focus);
  };
  const start = monthOf(now) === month ? now : first;

  return (
    <section class="calendar" aria-label="Calendar">
      <header>
        <button type="button" class="btn btn-bare btn-icon" onClick={() => move(-1)} aria-label="Previous month">
          <Icon name="left" />
        </button>
        <h2 class="display" aria-live="polite">
          {formatMonth(month)}
        </h2>
        <button type="button" class="btn btn-bare btn-icon" onClick={() => move(1)} aria-label="Next month">
          <Icon name="right" />
        </button>
      </header>
      <div class="week" aria-hidden="true">
        {names.map((day) => (
          <span key={day}>{formatWeekdayShort(day)}</span>
        ))}
      </div>
      <div class="days" ref={grid}>
        {days.map((day, i) => {
          const number = dayNumber(day);
          const workouts = byDay.get(number)?.length ?? 0;
          const resting = recovery.has(number);
          const state = workouts ? "trained" : resting ? "recovery" : day > now ? "ahead" : "open";
          const says = [workouts ? count(workouts, "workout", "workouts") : "", resting ? "recovery day" : "", day === now ? "today" : ""].filter(Boolean);
          return (
            <button
              key={day}
              type="button"
              class="day"
              data-day={day}
              data-today={day === now || undefined}
              style={i ? undefined : { gridColumnStart: blanks + 1 }}
              tabIndex={day === start ? 0 : -1}
              aria-label={`${formatWeekday(day)}, ${formatDate(day)}${says.length ? `, ${list(says)}` : ""}`}
              onKeyDown={(event) => walk(event, day)}
              onClick={() => openDay(day)}
            >
              <Arch state={state}>
                {i + 1}
                {workouts > 1 && <i class="day-more" />}
              </Arch>
            </button>
          );
        })}
      </div>
      <footer>
        <p class="small quiet">
          {trained || rested ? list([trained ? count(trained, "training day", "training days") : "", rested ? count(rested, "recovery day", "recovery days") : ""].filter(Boolean)) : "Nothing logged this month"}
        </p>
        {month !== monthOf(now) && (
          <button type="button" class="link" onClick={() => (chosen.value = null)}>
            Back to today
          </button>
        )}
      </footer>
    </section>
  );
}
