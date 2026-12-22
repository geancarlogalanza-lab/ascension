import { planRecovery, showLapses } from "@/app/open.ts";
import { inactivity, settings, streaks, today } from "@/data/store.ts";
import { formatDay, formatWeekdayShort } from "@/domain/time.ts";
import { describeVigil, vigilDays } from "@/domain/vigil.ts";
import { streakUnit } from "@/domain/words.ts";
import { Arch } from "@/ui/Arch.tsx";
import { Icon } from "@/ui/Icon.tsx";

/** Inactivity and the streak, side by side. They are separate systems with separate rules. */
export function Watch() {
  const { state } = inactivity.value.now;
  const watching = state !== "off" && state !== "waiting";
  const streak = settings.value.streak.on && streaks.value.all.length > 0;
  if (!watching && !streak) return null;
  return (
    <div class="watch panel">
      {watching && <Inactivity />}
      {streak && <Streak />}
    </div>
  );
}

function Inactivity() {
  const { now } = inactivity.value;
  const rules = settings.value.inactivity;
  const rule = now.lapse?.rule ?? rules[rules.length - 1]!;
  const { title, detail } = describeVigil(now, rule, settings.value, today.value);
  const pressing = now.state === "warning" || now.state === "lapsed";
  return (
    <section class="watch-part" data-state={now.state} aria-label="Inactivity">
      {now.threshold <= 7 && (
        <ol class="watch-days" aria-label={`${now.counted.length} of ${now.threshold} inactive days`}>
          {vigilDays(now, today.value).map(({ day, state }) => (
            <li key={day}>
              <Arch state={state} />
              <span>{day === today.value ? "Today" : formatWeekdayShort(day)}</span>
            </li>
          ))}
        </ol>
      )}
      <div class="watch-text">
        <h2>
          {pressing && <Icon name={now.state === "lapsed" ? "hourglass" : "warning"} size={20} />}
          {title}
        </h2>
        <p>{detail}</p>
        {pressing && <p>Tired, sick or hurt? Take the day. A recovery day is never held against you.</p>}
        <div class="watch-actions">
          {pressing && (
            <button type="button" class="btn btn-stone btn-small" onClick={() => void planRecovery(now.counted[0], today.value)}>
              <Icon name="moon" size={19} />
              Mark recovery days
            </button>
          )}
          <button type="button" class="link" onClick={() => void showLapses()}>
            {now.state === "lapsed" ? "Why was I penalized?" : "How this works"}
          </button>
        </div>
      </div>
    </section>
  );
}

const sentenceCase = (text: string) => text[0]!.toUpperCase() + text.slice(1);

function Streak() {
  const { current, longest, safeUntil } = streaks.value;
  const best = current && longest && current.length >= longest.length;
  return (
    <section class="watch-part watch-streak" aria-label="Streak">
      <p class="watch-flame" data-out={!current || undefined}>
        <Icon name="flame" size={26} />
        <b class="display numbers">{current?.length ?? 0}</b>
      </p>
      <div class="watch-text">
        <h2>{current ? `${sentenceCase(streakUnit(settings.value, 1))} streak` : "No streak right now"}</h2>
        <p>
          {!current
            ? `Your longest is ${longest?.length ?? 0}. The next workout starts a new one.`
            : `${best && current.length > 1 ? "This is your longest yet." : `Your longest is ${longest!.length}.`}${safeUntil ? ` A workout by ${formatDay(safeUntil, today.value).replace(/^(Today|Tomorrow)$/, (word) => word.toLowerCase())} keeps it going.` : ""}`}
        </p>
      </div>
    </section>
  );
}
