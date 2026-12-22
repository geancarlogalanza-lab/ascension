import { logWorkout, planRecovery, showWorkout } from "@/app/open.ts";
import { exercises, sources, today, training } from "@/data/store.ts";
import { dayNumber, formatDate, formatWeekday } from "@/domain/time.ts";
import type { Day } from "@/domain/types.ts";
import { summarizeWorkout, workoutName } from "@/domain/words.ts";
import { Icon } from "@/ui/Icon.tsx";
import { openSheet, SheetFrame, useSheet } from "@/ui/sheet.tsx";

export function openDay(day: Day): void {
  openSheet(() => <DaySheet day={day} />, { label: formatDate(day) });
}

function DaySheet({ day }: { day: Day }) {
  const { close } = useSheet();
  const workouts = training.value.byDay.get(dayNumber(day)) ?? [];
  const mark = sources.value.recovery.find((one) => one.day === day);
  const ahead = day > today.value;
  const then = (work: () => void) => () => {
    close();
    work();
  };
  return (
    <SheetFrame
      title={`${formatWeekday(day)}, ${formatDate(day)}`}
      foot={
        <>
          {!ahead && (
            <button type="button" class="btn btn-lit" onClick={then(() => void logWorkout(day))}>
              <Icon name="plus" />
              {workouts.length ? "Log another" : "Log workout"}
            </button>
          )}
          {(!workouts.length || mark) && (
            <button type="button" class="btn btn-stone" onClick={then(() => void planRecovery(day))}>
              <Icon name="moon" />
              {mark ? "Edit recovery day" : "Mark recovery day"}
            </button>
          )}
        </>
      }
    >
      {workouts.length > 0 && (
        <ul class="rows day-list">
          {workouts.map((workout) => (
            <li key={workout.id}>
              <button type="button" class="log-row" onClick={then(() => void showWorkout(workout.id))}>
                <span class="log-text">
                  <span>{workoutName(workout)}</span>
                  <span class="small quiet">{summarizeWorkout(workout, exercises.value) || "Logged without details"}</span>
                </span>
                <Icon name="right" size={20} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {mark && (
        <p class="day-mark">
          <Icon name="moon" size={20} />
          <span>
            {ahead ? "Planned recovery day" : "Recovery day"}
            {mark.note && <span class="quiet"> {mark.note}</span>}
          </span>
        </p>
      )}
      {!workouts.length && !mark && (
        <p class="quiet">{ahead ? "This day is still ahead. You can plan a recovery day, but only log a workout once it happened." : "Nothing recorded. If you trained and forgot to log it, add it now and everything is worked out again."}</p>
      )}
    </SheetFrame>
  );
}
