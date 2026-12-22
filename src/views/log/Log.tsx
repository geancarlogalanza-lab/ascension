import { computed, signal } from "@preact/signals";
import { useEffect, useRef, useState } from "preact/hooks";
import { logWorkout, planRecovery, showWorkout } from "@/app/open.ts";
import { derived, exercises, settings, sources, today, training } from "@/data/store.ts";
import { isFiltered, NO_FILTER, searchLog, type LogFilter, type LogItem } from "@/domain/search.ts";
import { formatMonth, formatWeekdayShort, monthOf } from "@/domain/time.ts";
import type { Id } from "@/domain/types.ts";
import { count, summarizeWorkout, workoutName } from "@/domain/words.ts";
import { Icon } from "@/ui/Icon.tsx";
import { Empty, PageHead, Xp } from "@/ui/parts.tsx";
import { Calendar } from "./Calendar.tsx";
import "./log.css";

const filter = signal<LogFilter>(NO_FILTER);
const items = computed(() => searchLog(derived.value, filter.value));

/** XP each workout earned, record bonus included. */
const earned = computed(() => {
  const by = new Map<Id, { xp: number; held: boolean }>();
  if (!settings.value.xp.on) return by;
  for (const entry of derived.value.progress.entries) {
    if (entry.kind !== "workout" && entry.kind !== "record") continue;
    by.set(entry.ref, { xp: (by.get(entry.ref)?.xp ?? 0) + entry.amount, held: entry.held });
  }
  return by;
});

export default function Log() {
  const { workouts } = sources.value;
  return (
    <div class="page">
      <PageHead title="Workout log" avatar="companion">
        <button type="button" class="btn btn-stone" onClick={() => void planRecovery()}>
          <Icon name="moon" />
          Recovery days
        </button>
        <button type="button" class="btn btn-lit" onClick={() => void logWorkout()}>
          <Icon name="plus" />
          Log workout
        </button>
      </PageHead>
      <div class="log">
        <Calendar />
        <section class="history" aria-label="History">
          {workouts.length > 0 && <Filters />}
          <History />
        </section>
      </div>
    </div>
  );
}

function Filters() {
  const now = filter.value;
  const set = (change: Partial<LogFilter>) => (filter.value = { ...filter.peek(), ...change });
  const used = [...exercises.value].filter((one) => training.value.exercises.has(one.id)).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <form class="filters" role="search" onSubmit={(event) => event.preventDefault()}>
      <label class="search">
        <span class="sr">Search workouts, exercises and notes</span>
        <Icon name="search" size={20} />
        <input class="input" type="search" placeholder="Search workouts, exercises, notes" value={now.text} onInput={(event) => set({ text: event.currentTarget.value })} />
      </label>
      <div class="filter-row">
        <label>
          <span class="sr">Show</span>
          <select class="input" value={now.kind} onChange={(event) => set({ kind: event.currentTarget.value as LogFilter["kind"] })}>
            <option value="all">Everything</option>
            <option value="workouts">Workouts</option>
            <option value="records">With a record</option>
            <option value="recovery">Recovery days</option>
          </select>
        </label>
        <label>
          <span class="sr">Exercise</span>
          <select class="input" value={now.exerciseId} disabled={!used.length} onChange={(event) => set({ exerciseId: event.currentTarget.value })}>
            <option value="">Any exercise</option>
            {used.map((exercise) => (
              <option key={exercise.id} value={exercise.id}>
                {exercise.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span class="sr">Period</span>
          <select class="input" value={now.period} onChange={(event) => set({ period: event.currentTarget.value as LogFilter["period"] })}>
            <option value="all">Any time</option>
            <option value="30">Last 30 days</option>
            <option value="90">Last 90 days</option>
            <option value="year">This year</option>
          </select>
        </label>
      </div>
      {isFiltered(now) && (
        <p class="filter-found" role="status">
          {count(items.value.length, "result", "results")}
          <button type="button" class="link" onClick={() => (filter.value = NO_FILTER)}>
            Clear filters
          </button>
        </p>
      )}
    </form>
  );
}

const STEP = 50;

function History() {
  const [shown, setShown] = useState(STEP);
  const all = items.value;
  const end = useRef<HTMLButtonElement>(null);
  const more = all.length > shown;

  useEffect(() => setShown(STEP), [filter.value]);
  useEffect(() => {
    if (!more) return;
    // Older months are added just before they scroll into view.
    const watch = new IntersectionObserver((entries) => entries[0]!.isIntersecting && setShown((now) => now + STEP), { rootMargin: "600px" });
    watch.observe(end.current!);
    return () => watch.disconnect();
  }, [more, shown]);

  if (!all.length) {
    return isFiltered(filter.value) ? (
      <Empty
        icon="search"
        title="No match"
        action={
          <button type="button" class="btn btn-stone" onClick={() => (filter.value = NO_FILTER)}>
            Clear filters
          </button>
        }
      >
        Nothing in your log fits all of these at once.
      </Empty>
    ) : (
      <Empty icon="log" title="Your log is empty">
        Log a workout whenever you train. A date is enough. Add exercises, sets and notes only if you want to.
      </Empty>
    );
  }

  const months: { month: string; items: LogItem[] }[] = [];
  for (const item of all.slice(0, shown)) {
    const month = monthOf(item.day);
    const last = months[months.length - 1];
    if (last?.month === month) last.items.push(item);
    else months.push({ month, items: [item] });
  }
  return (
    <>
      {months.map(({ month, items: group }) => (
        <section key={month} class="month" aria-label={formatMonth(month)}>
          <h2 class="display">{formatMonth(month)}</h2>
          <ul>
            {group.map((item) => (
              <Row key={item.workout?.id ?? item.mark!.day} item={item} />
            ))}
          </ul>
        </section>
      ))}
      {more && (
        <button ref={end} type="button" class="btn btn-stone btn-wide" onClick={() => setShown(shown + STEP)}>
          Show older
        </button>
      )}
    </>
  );
}

function Row({ item }: { item: LogItem }) {
  const date = (
    <span class="log-date">
      <b class="display">{+item.day.slice(8)}</b>
      <span>{formatWeekdayShort(item.day)}</span>
    </span>
  );
  if (item.mark) {
    return (
      <li>
        <button type="button" class="log-row log-rest" onClick={() => void planRecovery(item.day)}>
          {date}
          <span class="log-text">
            <span>
              <Icon name="moon" size={18} /> Recovery day{item.day > today.value ? ", planned" : ""}
            </span>
            {item.mark.note && <span class="small quiet">{item.mark.note}</span>}
          </span>
        </button>
      </li>
    );
  }
  const { workout } = item;
  const records = training.value.recordsIn.get(workout.id)?.length ?? 0;
  const xp = earned.value.get(workout.id);
  const summary = summarizeWorkout(workout, exercises.value);
  return (
    <li>
      <button type="button" class="log-row" onClick={() => void showWorkout(workout.id)}>
        {date}
        <span class="log-text">
          <span>{workoutName(workout)}</span>
          {summary && <span class="small quiet">{summary}</span>}
          {records > 0 && (
            <span class="log-record small">
              <Icon name="star" size={16} />
              {count(records, "record", "records")}
            </span>
          )}
        </span>
        {xp && <Xp amount={xp.xp} held={xp.held} />}
      </button>
    </li>
  );
}
