import { useEffect, useId, useMemo, useRef, useState } from "preact/hooks";
import { findExercise } from "@/data/actions.ts";
import { exercises, today, training } from "@/data/store.ts";
import { formatShort } from "@/domain/time.ts";
import { LIMITS } from "@/domain/validate.ts";

const MOST = 7;

/** A text field that knows the player's own exercises, latest first. Anything else can be typed. */
export function ExercisePicker({ value, invalid, focus = true, onPick, onCancel }: { value: string; invalid: boolean; focus?: boolean; onPick: (name: string) => void; onCancel: () => void }) {
  const id = useId();
  const [text, setText] = useState(value);
  const [active, setActive] = useState(-1);
  const [open, setOpen] = useState(focus);
  const input = useRef<HTMLInputElement>(null);
  const done = useRef(false);

  useEffect(() => {
    if (!focus) return;
    input.current?.focus();
    input.current?.select();
  }, []);

  const known = useMemo(
    () =>
      exercises.value
        .map((exercise) => ({ name: exercise.name, last: training.value.exercises.get(exercise.id)?.sessions.at(-1)?.day ?? "" }))
        .sort((a, b) => (a.last < b.last ? 1 : a.last > b.last ? -1 : a.name.localeCompare(b.name))),
    [exercises.value, training.value],
  );
  const typed = text.trim();
  const words = typed === value.trim() ? [] : typed.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = known.filter((one) => words.every((word) => one.name.toLowerCase().includes(word))).slice(0, MOST);
  const isNew = Boolean(typed) && !findExercise(exercises.value, typed);
  const options = [...matches.map((one) => ({ name: one.name, note: one.last && formatShort(one.last, today.value) })), ...(isNew ? [{ name: typed, note: "new exercise" }] : [])];

  const pick = (name: string) => {
    if (done.current || !name.trim()) return;
    done.current = true;
    onPick(name.trim());
  };

  return (
    <div class="picker">
      <input
        ref={input}
        class="input"
        type="text"
        role="combobox"
        aria-label="Exercise"
        aria-expanded={open && options.length > 0}
        aria-controls={`${id}-list`}
        aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
        aria-autocomplete="list"
        aria-invalid={invalid}
        autocomplete="off"
        autocapitalize="sentences"
        enterkeyhint="done"
        placeholder={known.length ? "Search yours or type a new one" : "Type the name of an exercise"}
        maxLength={LIMITS.name}
        value={text}
        onInput={(event) => {
          setText(event.currentTarget.value);
          setActive(-1);
        }}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            pick(active >= 0 ? options[active]!.name : typed);
          } else if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            onCancel();
          } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
            event.preventDefault();
            if (options.length) setActive((active + (event.key === "ArrowDown" ? 1 : active < 0 ? 0 : -1) + options.length) % options.length);
          }
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          setOpen(false);
          if (typed) pick(typed);
        }}
      />
      {open && options.length > 0 && (
        <ul id={`${id}-list`} role="listbox" aria-label="Your exercises">
          {options.map((option, i) => (
            <li
              key={option.name}
              id={`${id}-${i}`}
              role="option"
              aria-selected={i === active}
              // Keeps the keyboard open and the field focused until the choice is made.
              onPointerDown={(event) => event.preventDefault()}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => pick(option.name)}
            >
              <span>{option.name}</span>
              {option.note && <span class="small quiet">{option.note}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
