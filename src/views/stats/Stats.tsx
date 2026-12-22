import { computed, signal } from "@preact/signals";
import { useMemo, useState } from "preact/hooks";
import { logWorkout, showWorkout } from "@/app/open.ts";
import { detail, href } from "@/app/router.ts";
import { derived, exercises, inactivity, settings, streaks, today, training } from "@/data/store.ts";
import { exercisesIn, mainTrack, monthsIn, PERIODS, pointsOf, recordsIn, spanOf, summarize, weeksIn, type Bucket, type ExerciseRow, type Period, type Track } from "@/domain/stats.ts";
import { formatDate, formatMonth, formatRange, formatShort, monthOf } from "@/domain/time.ts";
import type { RecordEvent } from "@/domain/training.ts";
import type { Id } from "@/domain/types.ts";
import { count, describeRecord, describeStreakRule, exerciseName, formatBest, integer, number, streakUnit, summarizeSets } from "@/domain/words.ts";
import { ChartFrame, MonthColumns, Spark, TrendLine, WeekWall } from "@/ui/charts.tsx";
import { Figures } from "@/ui/Figures.tsx";
import { Icon } from "@/ui/Icon.tsx";
import { Choices, Empty, PageHead, Slits, SwitchRow } from "@/ui/parts.tsx";
import { openRename } from "./Rename.tsx";
import "./stats.css";

const period = signal<Period>("6");
const span = computed(() => spanOf(period.value, training.value, today.value));
const estimates = signal(false);

type Tab = "" | "exercises" | "records" | "streaks";
const TABS: { id: Tab; name: string }[] = [
  { id: "", name: "Overview" },
  { id: "exercises", name: "Exercises" },
  { id: "records", name: "Records" },
  { id: "streaks", name: "Streaks" },
];

export default function Stats() {
  const rest = detail.value;
  const tabs = TABS.filter((tab) => tab.id !== "streaks" || settings.value.streak.on);
  // Anything that is not the name of a tab is an exercise.
  const tab = tabs.find((one) => one.id === rest)?.id ?? "exercises";
  const exercise = tab === "exercises" && rest !== "exercises" ? rest : null;
  return (
    <div class="page">
      <PageHead title="Statistics" note="Counted from what you logged, and nothing else." avatar="small" />
      {training.value.workouts.length ? (
        <>
          <nav class="tabs" aria-label="Statistics">
            {tabs.map(({ id, name }) => (
              <a key={id} href={href("stats", id)} aria-current={id === tab ? "page" : undefined}>
                {name}
              </a>
            ))}
          </nav>
          {tab !== "streaks" && (
            <div class="stats-filter">
              <Choices hideLabel label="Period" value={period.value} options={PERIODS.map(({ id, name }) => ({ value: id, label: name }))} onChange={(next) => (period.value = next)} />
            </div>
          )}
          {tab === "" ? <Overview /> : tab === "records" ? <Records /> : tab === "streaks" ? <StreakHistory /> : exercise ? <Exercise key={exercise} id={exercise} /> : <Exercises />}
        </>
      ) : (
        <Empty
          icon="slits"
          title="Nothing to count yet"
          action={
            <button type="button" class="btn btn-lit" onClick={() => void logWorkout()}>
              Log your first workout
            </button>
          }
        >
          Once you log workouts, this page shows how often you train, how each exercise moves, and your records.
        </Empty>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ overview */

const summary = computed(() => summarize(span.value, training.value, derived.value.recovery));

function Overview() {
  const now = today.value;
  const { weekStart } = settings.value;
  const [weeks, months] = useMemo(
    () => [weeksIn(span.value, training.value, derived.value.recovery, weekStart), monthsIn(span.value, training.value, derived.value.recovery)],
    [span.value, training.value, derived.value.recovery, weekStart],
  );
  const { workouts, trained, rested, records, perWeek } = summary.value;
  const range = (bucket: Bucket) => formatRange(bucket.from, bucket.to, now);
  const tip = (bucket: Bucket, name: string) => (
    <>
      <b class="tip-key">{count(bucket.trained, "training day", "training days")}</b>
      {bucket.rested > 0 && (
        <span class="tip-key" data-mark="rested">
          {count(bucket.rested, "recovery day", "recovery days")}
        </span>
      )}
      {bucket.workouts > bucket.trained && <span>{bucket.workouts} workouts</span>}
      <span>{name}</span>
    </>
  );
  const rows = (buckets: Bucket[], name: (bucket: Bucket) => string) => [...buckets].reverse().map((bucket) => [name(bucket), bucket.trained, bucket.workouts, bucket.rested]);

  return (
    <div class="stats">
      <Figures
        items={[
          { label: workouts === 1 ? "Workout" : "Workouts", value: integer(workouts) },
          { label: trained === 1 ? "Training day" : "Training days", value: integer(trained) },
          perWeek !== null && { label: "Days a week, on average", value: number(Math.round(perWeek * 10) / 10) },
          { label: records === 1 ? "Personal record" : "Personal records", value: integer(records), to: href("stats", "records") },
          { label: rested === 1 ? "Recovery day" : "Recovery days", value: integer(rested) },
        ]}
      />
      <ChartFrame
        title="Week by week"
        note="Every lit window is a day you trained."
        legend={[
          { name: "Training day", mark: "trained" },
          { name: "Recovery day", mark: "rested" },
        ]}
        table={{ head: ["Week", "Training days", "Workouts", "Recovery days"], rows: rows(weeks, range) }}
      >
        <WeekWall buckets={weeks} tip={(bucket) => tip(bucket, range(bucket))} />
      </ChartFrame>
      <ChartFrame title="Training days per month" table={{ head: ["Month", "Training days", "Workouts", "Recovery days"], rows: rows(months, (bucket) => formatMonth(monthOf(bucket.from))) }}>
        <MonthColumns buckets={months} tip={(bucket) => tip(bucket, formatMonth(monthOf(bucket.from)))} />
      </ChartFrame>
    </div>
  );
}

/* ------------------------------------------------------------------ exercises */

const rows = computed(() => exercisesIn(span.value, training.value, exercises.value, settings.value.unit));

function Exercises() {
  const [text, setText] = useState("");
  const all = rows.value;
  const wanted = text.trim().toLowerCase();
  const shown = wanted ? all.filter((row) => row.name.toLowerCase().includes(wanted)) : all;
  if (!all.length) {
    return (
      <Empty icon="blades" title="No exercises in this period">
        Exercises show up here when you add them to a workout. You never have to.
      </Empty>
    );
  }
  return (
    <div class="stats">
      {all.length > 8 && (
        <label class="stats-search">
          <span class="sr">Find an exercise</span>
          <input class="input" type="search" placeholder="Find an exercise" value={text} onInput={(event) => setText(event.currentTarget.value)} />
        </label>
      )}
      <ul class="exercise-list">
        {shown.map((row) => (
          <ExerciseLine key={row.id} row={row} />
        ))}
      </ul>
      {!shown.length && <p class="quiet">No exercise matches that.</p>}
    </div>
  );
}

function ExerciseLine({ row }: { row: ExerciseRow }) {
  return (
    <li>
      <a href={href("stats", row.id)}>
        <span class="exercise-name">
          <span>{row.name}</span>
          <span class="small quiet">
            {count(row.sessions, "workout", "workouts")}, last on {formatShort(row.last, today.value)}
          </span>
        </span>
        <Spark points={row.points} />
        <span class="exercise-best numbers">
          {row.best ? formatBest(row.best.best) : "No sets"}
          <span class="small quiet">{row.records > 0 ? count(row.records, "record", "records") : row.best ? "best set" : ""}</span>
        </span>
        <Icon name="right" size={20} />
      </a>
    </li>
  );
}

const STEP = 12;

function Exercise({ id }: { id: Id }) {
  const history = training.value.exercises.get(id);
  const known = exercises.value.find((one) => one.id === id);
  const { unit } = settings.value;
  const [track, setTrack] = useState<Track>(() => (history ? mainTrack(history) : "weighted"));
  const [shown, setShown] = useState(STEP);
  const points = useMemo(() => (history ? pointsOf(history, span.value, track, unit) : []), [history, span.value, track, unit]);
  const back = (
    <a class="link stats-back" href={href("stats", "exercises")}>
      All exercises
    </a>
  );
  if (!history || !known) {
    return (
      <Empty icon="search" title="This exercise is not in your log" action={back}>
        It may have been renamed, or its workouts were deleted.
      </Empty>
    );
  }

  const row = rows.value.find((one) => one.id === id);
  const sessions = history.sessions.filter((session) => session.day >= span.value.from).reverse();
  const both = history.weighted && history.plain;
  const records = new Map(history.records.map((record) => [record.workoutId, record]));
  const best = points.reduce<(typeof points)[number] | null>((held, point) => (!held || point.value > held.value || (point.value === held.value && (point.best.reps ?? 0) > (held.best.reps ?? 0)) ? point : held), null);
  const canEstimate = track === "weighted" && points.some((point) => point.estimate !== null);
  const estimate = estimates.value && canEstimate;
  const label = track === "weighted" ? unit : "reps";

  return (
    <div class="stats">
      <header class="exercise-head">
        {back}
        <h2 class="display">
          {known.name}
          <button type="button" class="btn btn-bare btn-icon" onClick={() => openRename(id)} aria-label={`Rename ${known.name}`} title="Rename">
            <Icon name="edit" size={19} />
          </button>
        </h2>
        <dl class="facts">
          {best && (
            <div>
              <dt>Best set</dt>
              <dd>
                {formatBest(best.best)}, {formatShort(best.day, today.value)}
              </dd>
            </div>
          )}
          <div>
            <dt>Workouts</dt>
            <dd>{row?.sessions ?? 0}</dd>
          </div>
          <div>
            <dt>Records</dt>
            <dd>{row?.records ?? 0}</dd>
          </div>
          <div>
            <dt>First logged</dt>
            <dd>{formatDate(history.sessions[0]!.day)}</dd>
          </div>
        </dl>
      </header>

      {both && (
        <Choices<Track>
          hideLabel
          label="Sets"
          value={track}
          options={[
            { value: "weighted", label: "Sets with weight" },
            { value: "plain", label: "Sets without weight" },
          ]}
          onChange={setTrack}
        />
      )}
      {points.length > 1 ? (
        <div>
          <ChartFrame
            title={track === "weighted" ? "Heaviest set of each workout" : "Most reps in a set"}
            legend={[
              { name: "Recorded", mark: "line" },
              { name: "Personal record", mark: "record" },
              ...(estimate ? [{ name: "Estimated one-rep max", mark: "estimate" as const }] : []),
            ]}
            table={{
              head: ["Date", "Best set", "Record", ...(estimate ? [`Estimated max, ${unit}`] : [])],
              rows: [...points].reverse().map((point) => [formatDate(point.day), formatBest(point.best), point.record ? "Yes" : "", ...(estimate ? [point.estimate ?? ""] : [])]),
            }}
          >
            <TrendLine
              points={points}
              unit={label}
              estimate={estimate}
              today={today.value}
              tip={(point) => (
                <>
                  <b class="tip-key">{formatBest(point.best)}</b>
                  {estimate && point.estimate !== null && (
                    <span class="tip-key" data-mark="estimate">
                      About {number(point.estimate)} {unit}, estimated
                    </span>
                  )}
                  {point.record && <span>Personal record</span>}
                  <span>{formatDate(point.day)}</span>
                </>
              )}
            />
          </ChartFrame>
          {canEstimate && (
            <SwitchRow
              label="Show an estimated one-rep max"
              note="A calculation from your sets of 1 to 12 reps, with Epley's formula. You did not lift it, so it never counts as a record."
              checked={estimates.value}
              onChange={(on) => (estimates.value = on)}
            />
          )}
        </div>
      ) : (
        <p class="quiet">{points.length ? "One set to go on so far. A line needs at least two workouts." : "No sets with numbers in this period, so there is nothing to draw."}</p>
      )}

      <section aria-labelledby="sessions">
        <h2 class="display stats-title" id="sessions">
          Workouts
        </h2>
        {sessions.length ? (
          <ul class="session-list">
            {sessions.slice(0, shown).map((session) => {
              const record = records.get(session.workoutId);
              return (
                <li key={session.workoutId}>
                  <button type="button" onClick={() => void showWorkout(session.workoutId)}>
                    <span class="session-day">{formatShort(session.day, today.value)}</span>
                    <span class="numbers">{summarizeSets(session) || "No sets"}</span>
                    {record && (
                      <span class="session-record small">
                        <Icon name="star" size={16} />
                        {describeRecord(record)}
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>
        ) : (
          <p class="quiet">None in this period.</p>
        )}
        {sessions.length > shown && (
          <button type="button" class="btn btn-stone btn-wide" onClick={() => setShown(shown + STEP * 3)}>
            Show older
          </button>
        )}
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ records */

function Records() {
  const [shown, setShown] = useState(40);
  const all = useMemo(() => recordsIn(span.value, training.value), [span.value, training.value]);
  const months: { month: string; records: RecordEvent[] }[] = [];
  for (const record of all.slice(0, shown)) {
    const month = monthOf(record.day);
    const last = months[months.length - 1];
    if (last?.month === month) last.records.push(record);
    else months.push({ month, records: [record] });
  }
  return (
    <div class="stats">
      <p class="quiet stats-words">The first time you do an exercise sets the starting point. After that, more weight is a record, and so are more reps with the same weight.</p>
      {!all.length && (
        <Empty icon="star" title="No records in this period">
          They are found on their own when you log sets with a weight or reps.
        </Empty>
      )}
      {months.map(({ month, records }) => (
        <section key={month} aria-label={formatMonth(month)}>
          <h2 class="display stats-title">
            {formatMonth(month)} <span class="small quiet">{count(all.filter((record) => monthOf(record.day) === month).length, "record", "records")}</span>
          </h2>
          <ul class="record-list">
            {records.map((record) => (
              <li key={`${record.workoutId}${record.exerciseId}`}>
                <button type="button" onClick={() => void showWorkout(record.workoutId)}>
                  <Icon name="star" size={20} />
                  <span>
                    <span class="record-name">{exerciseName(exercises.value, record.exerciseId)}</span>
                    <span class="numbers quiet">{describeRecord(record)}</span>
                  </span>
                  <span class="small quiet">{formatShort(record.day, today.value)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {all.length > shown && (
        <button type="button" class="btn btn-stone btn-wide" onClick={() => setShown(shown + 80)}>
          Show older
        </button>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ streaks */

function StreakHistory() {
  const { all, current, longest } = streaks.value;
  const now = today.value;
  const { streak } = settings.value;
  const unit = (length: number) => streakUnit(settings.value, length);
  const most = longest?.length ?? 1;
  const resets = inactivity.value.lapses.some((lapse) => lapse.rule.streak.on);
  return (
    <div class="stats">
      <Figures
        items={[
          { label: current ? `Right now, ${unit(current.length)}` : "No streak right now", value: integer(current?.length ?? 0) },
          { label: `Longest, ${unit(most)}`, value: integer(longest?.length ?? 0) },
          { label: all.length === 1 ? "Streak so far" : "Streaks so far", value: integer(all.length) },
        ]}
      />
      <p class="quiet stats-words">
        {describeStreakRule(settings.value)} {resets && "An inactivity penalty that resets the streak ends it too. "}
        <a class="link" href={href("settings", "streaks")}>
          Change how streaks work
        </a>
      </p>
      <section aria-labelledby="streaks">
        <h2 class="display stats-title" id="streaks">
          Every streak
        </h2>
        <ol class="streak-list">
          {[...all].reverse().map((one) => (
            <li key={one.from}>
              <span class="streak-length numbers">{one.length}</span>
              <Slits share={one.length / most} label={`${one.length} ${unit(one.length)}`} />
              <span class="streak-when">
                {formatRange(one.from, one.to, now)}
                <span class="small quiet">
                  {one === current
                    ? "Still going"
                    : one.endedBy === "penalty"
                      ? "Ended by the inactivity penalty"
                      : streak.mode === "weeks"
                        ? `A week with fewer than ${streak.perWeek}`
                        : `More than ${count(streak.gap, "day", "days")} off`}
                  {one === longest && all.length > 1 ? ". Your longest" : ""}
                </span>
              </span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
