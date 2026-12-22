import type { ComponentChildren } from "preact";
import { useEffect, useId, useRef, useState } from "preact/hooks";
import { go } from "@/app/router.ts";
import type { Outcome } from "@/domain/outcome.ts";
import { Icon } from "@/ui/Icon.tsx";
import { useNumber } from "@/ui/parts.tsx";
import { failed, toast } from "@/ui/toast.tsx";

/** Saves something and says so only when it did not work. The control itself shows the new value. */
export const save = (work: Promise<Outcome>): void => void work.catch(failed);

export function Section({ title, note, children }: { title: string; note?: ComponentChildren; children: ComponentChildren }) {
  return (
    <section class="settings-section" aria-labelledby="section">
      <header>
        <h2 class="display" id="section" tabIndex={-1}>
          {title}
        </h2>
        {note && <p class="quiet">{note}</p>}
      </header>
      {children}
    </section>
  );
}

export const Group = ({ title, note, children }: { title: string; note?: ComponentChildren; children: ComponentChildren }) => (
  <div class="settings-group" role="group" aria-label={title}>
    <h3>{title}</h3>
    {note && <p class="quiet small">{note}</p>}
    {children}
  </div>
);

type RowProps = { label: string; note?: ComponentChildren; value: number | null; onChange: (value: number | null) => void; min: number; max: number; unit?: string; disabled?: boolean; onLeave?: () => void };

/** A number at the end of a row. Reports every valid value, and null while there is none. */
export function NumberRow({ label, note, value, onChange, min, max, unit, disabled, onLeave }: RowProps) {
  const id = useId();
  const { input, problem } = useNumber(value, onChange, { min, max });
  return (
    <div class="setting">
      <label for={id}>
        {label}
        {problem ? (
          <span class="field-error" id={`${id}-note`} role="alert">
            {problem}
          </span>
        ) : (
          note && (
            <span class="setting-note" id={`${id}-note`}>
              {note}
            </span>
          )
        )}
      </label>
      <span class={`setting-number${unit ? " with-unit" : ""}`}>
        <input
          {...input}
          id={id}
          class="input numbers"
          disabled={disabled}
          aria-invalid={Boolean(problem)}
          aria-describedby={problem || note ? `${id}-note` : undefined}
          onBlur={onLeave}
          onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
        />
        {unit && <span class="unit">{unit}</span>}
      </span>
    </div>
  );
}

/** The same row, saved when the field is left. Anything invalid goes back to what it was. */
export function SavedNumberRow({ value, onSave, ...row }: Omit<RowProps, "value" | "onChange" | "onLeave"> & { value: number; onSave: (value: number) => void }) {
  const [draft, setDraft] = useState<number | null>(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <NumberRow
      {...row}
      value={draft}
      onChange={setDraft}
      onLeave={() => {
        if (draft === null) setDraft(value);
        else if (draft !== value) onSave(draft);
      }}
    />
  );
}

/** For small numbers: two buttons, saved with every press. */
export function StepperRow({ label, note, value, min, max, onChange, disabled }: { label: string; note?: ComponentChildren; value: number; min: number; max: number; onChange: (value: number) => void; disabled?: boolean }) {
  const id = useId();
  const step = (by: number) => onChange(Math.min(max, Math.max(min, value + by)));
  return (
    <div class="setting" role="group" aria-labelledby={id}>
      <span id={id}>
        {label}
        {note && <span class="setting-note">{note}</span>}
      </span>
      <span class="stepper">
        <button type="button" class="btn btn-stone btn-icon" aria-label="One less" disabled={disabled || value <= min} onClick={() => step(-1)}>
          <Icon name="minus" size={20} />
        </button>
        <output class="numbers">{value}</output>
        <button type="button" class="btn btn-stone btn-icon" aria-label="One more" disabled={disabled || value >= max} onClick={() => step(1)}>
          <Icon name="plus" size={20} />
        </button>
      </span>
    </div>
  );
}

/** Holds changes until they are saved. It stays in reach at the bottom while there are any. */
type Held<T> = { base: string; draft: T };
const waiting = new Map<string, Held<unknown>>();

/**
 * Values that are only saved together. Leaving the page keeps them until the app is closed and offers
 * the way back. They belong to the values they started from, so once others are saved they are dropped.
 */
export function useDraft<T>(section: string, start: T, left: string) {
  const base = JSON.stringify(start);
  const [held, setHeld] = useState(() => (waiting.get(section) as Held<T> | undefined) ?? { base, draft: start });
  const draft = held.base === base ? held.draft : start;
  const dirty = JSON.stringify(draft) !== base;
  const latest = useRef({ base, draft, dirty });
  latest.current = { base, draft, dirty };
  useEffect(
    () => () => {
      const { dirty, ...now } = latest.current;
      waiting.delete(section);
      if (!dirty) return;
      waiting.set(section, now);
      toast(left, { about: section, action: { label: "Go back", run: () => go("settings", section) } });
    },
    [],
  );
  const setDraft = (change: T | ((now: T) => T)) =>
    setHeld((now) => {
      const from = now.base === base ? now.draft : start;
      return { base, draft: typeof change === "function" ? (change as (now: T) => T)(from) : change };
    });
  return { draft, setDraft, dirty };
}

export function ApplyBar({ shown, children, onSave, onDiscard, blocked }: { shown: boolean; children: ComponentChildren; onSave: () => void; onDiscard: () => void; blocked?: boolean }) {
  if (!shown) return null;
  return (
    <div class="apply panel" role="region" aria-label="Unsaved changes">
      <div class="apply-text">{children}</div>
      <div class="apply-actions">
        <button type="button" class="btn btn-lit" disabled={blocked} onClick={onSave}>
          Save changes
        </button>
        <button type="button" class="btn btn-bare" onClick={onDiscard}>
          Discard
        </button>
      </div>
    </div>
  );
}
