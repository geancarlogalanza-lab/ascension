import { useMemo, useState } from "preact/hooks";
import { markingRecovery, markRecovery, noteRecovery, unmarkingRecovery, unmarkRecovery } from "@/data/actions.ts";
import { preview, sources, today, training } from "@/data/store.ts";
import { addDays, dayNumber, daysBetween, formatDate, formatRange, formatShort, formatWeekday } from "@/domain/time.ts";
import type { Day } from "@/domain/types.ts";
import { LIMITS } from "@/domain/validate.ts";
import { count, signed } from "@/domain/words.ts";
import { consequences } from "@/ui/consequences.tsx";
import { Icon } from "@/ui/Icon.tsx";
import { useOnce } from "@/ui/once.ts";
import { Field, TextField } from "@/ui/parts.tsx";
import { confirm, openSheet, SheetFrame, useSheet } from "@/ui/sheet.tsx";
import { failed, toast } from "@/ui/toast.tsx";
import "./log.css";

/** Longer than this is almost certainly a slip in the date field. */
const MOST_DAYS = 120;

export function openRecovery(from?: Day, to?: Day): void {
  const mark = from && !to && sources.peek().recovery.find((one) => one.day === from);
  openSheet(() => (mark ? <EditMark day={from} /> : <Mark from={from ?? today.peek()} to={to ?? from ?? today.peek()} />), { label: "Recovery days" });
}

const describeEffect = (penalties: { added: number; removed: number }, net: number) =>
  penalties.removed > 0 ? `This takes back ${count(penalties.removed, "inactivity penalty", "inactivity penalties")}${net > 0 ? `, ${signed(net)} XP` : ""}.` : "";

function Mark(start: { from: Day; to: Day }) {
  const { close } = useSheet();
  const { busy, once } = useOnce();
  const [from, setFrom] = useState(start.from);
  const [to, setTo] = useState(start.to);
  const [note, setNote] = useState("");
  const now = today.value;

  const days = daysBetween(from, to) + 1;
  const error = days < 1 ? "The last day has to come after the first." : days > MOST_DAYS ? `Mark up to ${MOST_DAYS} days at a time.` : null;
  const marked = new Set(sources.value.recovery.map((one) => one.day));
  const fresh = error ? [] : Array.from({ length: days }, (_, i) => addDays(from, i)).filter((day) => !marked.has(day));
  const trained = fresh.filter((day) => training.value.byDay.has(dayNumber(day))).length;
  const effect = useMemo(() => (error || !fresh.length ? null : preview(markingRecovery(from, to))), [from, to, sources.value]);

  const save = () =>
    once(async () => {
      const outcome = await markRecovery(from, to, note);
      close();
      const back = outcome.penalties.removed ? " The penalty was taken back." : "";
      toast(`${fresh.length === 1 ? "Recovery day" : `${fresh.length} recovery days`} marked.${back}`, { about: "recovery", action: { label: "Undo", run: () => void unmarkRecovery(...fresh).catch(failed) } });
    });

  return (
    <SheetFrame
      title="Recovery days"
      foot={
        <button type="button" class="btn btn-lit" disabled={!fresh.length || busy} onClick={save}>
          <Icon name="moon" />
          {fresh.length > 1 ? `Mark ${fresh.length} days` : "Mark recovery day"}
        </button>
      }
    >
      <div class="stack">
        <p class="quiet">Rest is part of training. A recovery day never counts as inactive and never breaks a streak. You can mark days in the past or plan ahead.</p>
        <div class="two">
          <Field label="First day">
            {(id) => (
              <input
                id={id}
                class="input"
                type="date"
                value={from}
                onChange={(event) => {
                  const next = event.currentTarget.value;
                  if (!next) return void (event.currentTarget.value = from);
                  if (to < next || to === from) setTo(next);
                  setFrom(next);
                }}
              />
            )}
          </Field>
          <Field label="Last day" error={error}>
            {(id, noted) => <input id={id} class="input" type="date" min={from} value={to} aria-describedby={noted} aria-invalid={Boolean(error)} onChange={(event) => (event.currentTarget.value ? setTo(event.currentTarget.value) : (event.currentTarget.value = to))} />}
          </Field>
        </div>
        <TextField label="Note" value={note} max={LIMITS.description} onChange={setNote} placeholder="Optional" />
        {!error && !fresh.length && <p>{days === 1 ? "That day is" : `${formatRange(from, to, now)} are`} already marked.</p>}
        {fresh.length > 0 && (
          <p role="status">
            {fresh.length < days ? `${count(fresh.length, "day", "days")} still to mark. ` : ""}
            {trained > 0 && `${count(trained, "of these days has", "of these days have")} a workout too, and the workout counts. `}
            {effect && describeEffect(effect.penalties, effect.net)}
          </p>
        )}
      </div>
    </SheetFrame>
  );
}

function EditMark({ day }: { day: Day }) {
  const { close } = useSheet();
  const mark = sources.value.recovery.find((one) => one.day === day);
  const [note, setNote] = useState(mark?.note ?? "");
  if (!mark) return null;

  const remove = async () => {
    const lines = consequences(preview(unmarkingRecovery([day])));
    // Only worth a question when it changes something besides the mark.
    if (lines.length && !(await confirm({ title: "Remove this recovery day?", body: lines.map((line) => <p key={line}>{line}</p>), confirm: "Remove it", cancel: "Keep it", harm: true }))) return;
    try {
      await unmarkRecovery(day);
      close();
      toast(`${formatShort(day, today.value)} is no longer a recovery day.`, { about: "recovery", action: { label: "Undo", run: () => void markRecovery(day, day, mark.note).catch(failed) } });
    } catch (error) {
      failed(error);
    }
  };
  return (
    <SheetFrame
      title={day > today.value ? "Planned recovery day" : "Recovery day"}
      foot={
        <>
          <button type="button" class="btn btn-lit" disabled={note.trim() === mark.note} onClick={() => void noteRecovery(day, note).then(close, failed)}>
            Save note
          </button>
          <button type="button" class="btn btn-bare btn-harm foot-end" onClick={() => void remove()}>
            <Icon name="trash" size={20} />
            Remove
          </button>
        </>
      }
    >
      <div class="stack">
        <p>
          {formatWeekday(day)}, {formatDate(day)}
        </p>
        <TextField label="Note" value={note} max={LIMITS.description} onChange={setNote} placeholder="Optional" focus />
      </div>
    </SheetFrame>
  );
}
