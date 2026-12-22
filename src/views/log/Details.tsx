import { editWorkout, repeatWorkout } from "@/app/open.ts";
import { href } from "@/app/router.ts";
import { derived, exercises, settings, sources, today, training } from "@/data/store.ts";
import { dayIn, formatDate, formatDay, formatWeekday } from "@/domain/time.ts";
import type { Id } from "@/domain/types.ts";
import { describeRecord, exerciseName, summarizeSets, workoutName } from "@/domain/words.ts";
import { removeWorkout } from "@/ui/consequences.tsx";
import { Icon } from "@/ui/Icon.tsx";
import { Xp } from "@/ui/parts.tsx";
import { openSheet, SheetFrame, useSheet } from "@/ui/sheet.tsx";
import "./log.css";

export function openDetails(id: Id): void {
  openSheet(() => <Details id={id} />, { kind: "side", label: "Workout" });
}

function Details({ id }: { id: Id }) {
  const { close } = useSheet();
  const workout = sources.value.workouts.find((one) => one.id === id);
  if (!workout) {
    return (
      <SheetFrame title="Workout">
        <p class="quiet">This workout is no longer in your log.</p>
      </SheetFrame>
    );
  }
  const { xp, timeZone } = settings.value;
  const records = training.value.recordsIn.get(id) ?? [];
  const gains = xp.on ? derived.value.progress.entries.filter((entry) => entry.ref === id && (entry.kind === "workout" || entry.kind === "record")) : [];
  const logged = dayIn(workout.createdAt, timeZone);
  return (
    <SheetFrame
      title={workoutName(workout)}
      foot={
        <>
          <button
            type="button"
            class="btn btn-stone"
            onClick={() => {
              close();
              void editWorkout(id);
            }}
          >
            <Icon name="edit" size={20} />
            Edit
          </button>
          <button
            type="button"
            class="btn btn-stone"
            title="Start a new workout with these exercises"
            onClick={() => {
              close();
              void repeatWorkout(id);
            }}
          >
            <Icon name="copy" size={20} />
            Repeat
          </button>
          <button type="button" class="btn btn-bare btn-harm foot-end" onClick={() => void removeWorkout(id).then((gone) => gone && close())}>
            <Icon name="trash" size={20} />
            Delete
          </button>
        </>
      }
    >
      <div class="details">
        <p class="details-when">
          {formatWeekday(workout.day)}, {formatDate(workout.day)}
          {logged !== workout.day && <span class="quiet">, logged {formatDay(logged, today.value).toLowerCase() === "today" ? "today" : formatDate(logged)}</span>}
        </p>
        {xp.on && (
          <ul class="details-xp">
            {gains.map((gain) => (
              <li key={gain.key}>
                <Xp amount={gain.amount} held={gain.held} />
                {gain.kind === "workout" ? "for showing up" : records.length > 1 ? "for personal records" : "for a personal record"}
              </li>
            ))}
            {!gains.some((gain) => gain.kind === "workout") && <li class="quiet">An earlier workout that day already earned its XP.</li>}
          </ul>
        )}
        {workout.entries.length > 0 ? (
          <ul class="details-list">
            {workout.entries.map((entry) => {
              const record = records.find((one) => one.exerciseId === entry.exerciseId);
              const first = workout.entries.find((one) => one.exerciseId === entry.exerciseId) === entry;
              return (
                <li key={entry.id}>
                  <h3>
                    <a class="details-name" href={href("stats", entry.exerciseId)} onClick={close} title="See the history of this exercise">
                      {exerciseName(exercises.value, entry.exerciseId)}
                    </a>
                  </h3>
                  {entry.sets.length > 0 && <p class="numbers">{summarizeSets(entry)}</p>}
                  {record && first && (
                    <p class="log-record">
                      <Icon name="star" size={17} />
                      Record: {describeRecord(record)}
                    </p>
                  )}
                  {entry.note && <p class="quiet">{entry.note}</p>}
                </li>
              );
            })}
          </ul>
        ) : (
          <p class="quiet">Logged without exercises. That counts just as much.</p>
        )}
        {workout.notes && (
          <section>
            <h3 class="field-label">Notes</h3>
            <p class="details-notes">{workout.notes}</p>
          </section>
        )}
      </div>
    </SheetFrame>
  );
}
