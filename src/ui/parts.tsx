import { Avatar } from "@/avatar/Avatar.tsx";
import { shownIn } from "@/avatar/state.ts";
import type { ComponentChildren } from "preact";
import { useEffect, useId, useState } from "preact/hooks";
import { signed } from "@/domain/words.ts";
import { Icon, type IconName } from "./Icon.tsx";

/** A row of windows that light up with progress. */
export function Slits({ share, label, tall = false }: { share: number; label: string; tall?: boolean }) {
  return (
    <div class={`slits${tall ? " slits-tall" : ""}`} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)}>
      <i style={{ "--share": String(share) }} />
    </div>
  );
}

export function Xp({ amount, held = false }: { amount: number; held?: boolean }) {
  return (
    <span class="xp" data-loss={amount < 0 || undefined} data-held={held || undefined}>
      {signed(amount)} XP{held ? " held" : ""}
    </span>
  );
}

export function Empty({ icon, title, children, action }: { icon: IconName; title: string; children?: ComponentChildren; action?: ComponentChildren }) {
  return (
    <div class="empty">
      <Icon name={icon} size={34} />
      <h3 class="display">{title}</h3>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

export function Field({ label, hint, error, children }: { label: string; hint?: ComponentChildren; error?: string | null; children: (id: string, describedBy: string | undefined) => ComponentChildren }) {
  const id = useId();
  const note = error || hint ? `${id}-note` : undefined;
  return (
    <div class="field">
      <label class="field-label" for={id}>
        {label}
      </label>
      {children(id, note)}
      {error ? (
        <p class="field-error" id={note} role="alert">
          {error}
        </p>
      ) : (
        hint && (
          <p class="field-hint" id={note}>
            {hint}
          </p>
        )
      )}
    </div>
  );
}

type TextProps = { label: string; value: string; onChange: (value: string) => void; hint?: ComponentChildren; error?: string | null; placeholder?: string; max?: number; focus?: boolean; lines?: boolean };

export function TextField({ label, value, onChange, hint, error, placeholder, max, focus, lines }: TextProps) {
  return (
    <Field label={label} hint={hint} error={error}>
      {(id, note) => {
        const shared = { id, class: "input", value, placeholder, maxLength: max, "aria-describedby": note, "aria-invalid": Boolean(error), autocomplete: "off" } as const;
        return lines ? (
          <textarea {...shared} rows={3} onInput={(event) => onChange(event.currentTarget.value)} />
        ) : (
          <input {...shared} type="text" data-focus={focus || undefined} onInput={(event) => onChange(event.currentTarget.value)} />
        );
      }}
    </Field>
  );
}

/** Accepts "62.5" and "62,5". Null when empty, NaN when it is not a number. */
export function parseNumber(text: string): number | null {
  const clean = text.trim().replace(",", ".");
  if (!clean) return null;
  return /^\d*\.?\d*$/.test(clean) && clean !== "." ? Number(clean) : NaN;
}

type NumberRules = { min?: number; max?: number; whole?: boolean };
type NumberProps = NumberRules & { label: string; value: number | null; onChange: (value: number | null) => void; unit?: string; hint?: ComponentChildren; error?: string | null; disabled?: boolean };

function readNumber(text: string, { min = 0, max = 1_000_000, whole = true }: NumberRules): { value: number | null; problem: string | null } {
  const value = parseNumber(text);
  if (value === null) return { value, problem: null };
  if (Number.isNaN(value)) return { value: null, problem: "Use numbers only." };
  if (whole && !Number.isInteger(value)) return { value: null, problem: "Use a whole number." };
  if (value < min || value > max) return { value: null, problem: `Choose between ${min.toLocaleString("en-US")} and ${max.toLocaleString("en-US")}.` };
  return { value, problem: null };
}

/** The text of a number field. It keeps what is being typed, and only reports values that are valid. */
export function useNumber(value: number | null, onChange: (value: number | null) => void, rules: NumberRules) {
  const [text, setText] = useState(value === null ? "" : String(value));
  const read = readNumber(text, rules);
  useEffect(() => {
    if (read.value !== value) setText(value === null ? "" : String(value));
  }, [value]);
  return {
    problem: read.problem,
    input: {
      type: "text",
      inputMode: rules.whole === false ? "decimal" : "numeric",
      autocomplete: "off",
      value: text,
      onInput: (event: { currentTarget: HTMLInputElement }) => {
        setText(event.currentTarget.value);
        onChange(readNumber(event.currentTarget.value, rules).value);
      },
    } as const,
  };
}

export function NumberField({ label, value, onChange, min, max, whole, unit, hint, error, disabled }: NumberProps) {
  const { input, problem } = useNumber(value, onChange, { min, max, whole });
  return (
    <Field label={label} hint={hint} error={error ?? problem}>
      {(id, note) => (
        <span class={unit ? "with-unit" : undefined}>
          <input {...input} id={id} class="input numbers" disabled={disabled} aria-describedby={note} aria-invalid={Boolean(error ?? problem)} />
          {unit && <span class="unit">{unit}</span>}
        </span>
      )}
    </Field>
  );
}

type SelectProps = { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void; hint?: ComponentChildren };

export const SelectField = ({ label, value, options, onChange, hint }: SelectProps) => (
  <Field label={label} hint={hint}>
    {(id, note) => (
      <select id={id} class="input" aria-describedby={note} value={value} onChange={(event) => onChange(event.currentTarget.value)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    )}
  </Field>
);

type ChoiceProps<T> = { label: string; value: T; options: { value: T; label: ComponentChildren; note?: string }[]; onChange: (value: T) => void; hideLabel?: boolean };

export function Choices<T extends string | number>({ label, value, options, onChange, hideLabel }: ChoiceProps<T>) {
  const name = useId();
  return (
    <fieldset class="field">
      <legend class={hideLabel ? "sr" : "field-label"}>{label}</legend>
      <div class="choices">
        {options.map((option) => (
          <label key={option.value} class="choice">
            <input type="radio" name={name} checked={option.value === value} onChange={() => onChange(option.value)} />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function SwitchRow({ label, note, checked, onChange, disabled }: { label: string; note?: ComponentChildren; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean }) {
  const id = useId();
  return (
    <div class="setting">
      <label for={id}>
        {label}
        {note && <span class="setting-note">{note}</span>}
      </label>
      <input id={id} class="switch" type="checkbox" role="switch" checked={checked} disabled={disabled} onChange={(event) => onChange(event.currentTarget.checked)} />
    </div>
  );
}

type HeadProps = { title: string; note?: ComponentChildren; children?: ComponentChildren; /** How large the avatar stands beside the heading, if it does. */ avatar?: "companion" | "small" };

export const PageHead = ({ title, note, children, avatar }: HeadProps) => {
  const beside = avatar && shownIn("page") ? avatar : undefined;
  return (
    <header class="page-head" data-avatar={beside}>
      <div>
        <h1 class="display">{title}</h1>
        {note && <p class="quiet">{note}</p>}
      </div>
      {children && <div class="page-actions">{children}</div>}
      {beside && <Avatar mode={beside} />}
    </header>
  );
};
