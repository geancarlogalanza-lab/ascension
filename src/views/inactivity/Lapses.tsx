import { planRecovery } from "@/app/open.ts";
import { href } from "@/app/router.ts";
import { derived, inactivity, settings, today } from "@/data/store.ts";
import type { Lapse } from "@/domain/inactivity.ts";
import { formatDate, formatShort } from "@/domain/time.ts";
import { describeRule, lapseDays, lapseEffects, lapseRange } from "@/domain/vigil.ts";
import { count } from "@/domain/words.ts";
import { Arch } from "@/ui/Arch.tsx";
import { Icon } from "@/ui/Icon.tsx";
import { openSheet, SheetFrame, useSheet } from "@/ui/sheet.tsx";
import "./lapses.css";

export function openLapses(): void {
  openSheet(() => <Lapses />, { kind: "side", label: "Inactivity" });
}

/** The rule and everything it ever did, with the reason for each. */
function Lapses() {
  const { close } = useSheet();
  const rules = settings.value.inactivity;
  const rule = rules[rules.length - 1]!;
  const lapses = [...inactivity.value.lapses].reverse();
  return (
    <SheetFrame
      title="Inactivity"
      foot={
        <a class="btn btn-stone" href={href("settings", "inactivity")} onClick={close}>
          <Icon name="levers" size={20} />
          {rule.on ? "Change the rule" : "Open its settings"}
        </a>
      }
    >
      <div class="stack">
        {rule.on ? (
          <section class="rule">
            <ol>
              {describeRule(rule, settings.value).map(({ days, what }, i, all) => (
                <li key={days}>
                  <Arch state={i === all.length - 1 ? "last" : i === all.length - 2 ? "near" : "far"} />
                  <div>
                    <h3>{days}</h3>
                    <p>{what}</p>
                  </div>
                </li>
              ))}
            </ol>
            <p class="quiet">
              Only whole calendar days in {settings.value.timeZone.replaceAll("_", " ")} count, and today is never judged before midnight. Recovery days {rule.recovery === "pause" ? "are skipped" : "start the count over"}. Your workouts, your
              achievements and the level you reached are never taken away.
            </p>
          </section>
        ) : (
          <p>The rule is off. Days without a workout are not counted, and nothing can be taken.</p>
        )}
        <section class="lapses">
          <h3 class="display">Penalties so far</h3>
          {lapses.length ? (
            <ul class="rows">
              {lapses.map((lapse) => (
                <Past key={lapse.key} lapse={lapse} />
              ))}
            </ul>
          ) : (
            <p class="quiet">None.</p>
          )}
        </section>
      </div>
    </SheetFrame>
  );
}

function Past({ lapse }: { lapse: Lapse }) {
  const days = lapseDays(lapse);
  return (
    <li>
      <h4>
        {lapseRange(lapse, today.value)}
        {!lapse.endedOn && <span class="tag">Still running</span>}
      </h4>
      <p>
        {count(days.length, "day", "days")} without a workout after the one on {formatShort(lapse.lastActive, today.value)}. The limit was {lapse.rule.threshold}, so the penalty started on {formatDate(lapse.startsOn)}.
        {lapse.endedOn && ` Your workout on ${formatShort(lapse.endedOn, today.value)} ended it.`}
      </p>
      <ul>
        {lapseEffects(lapse, derived.value).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <button type="button" class="btn btn-stone btn-small" onClick={() => void planRecovery(days[0], days[days.length - 1])}>
        <Icon name="moon" size={19} />
        These were recovery days
      </button>
    </li>
  );
}
