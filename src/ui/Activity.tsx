import { computed } from "@preact/signals";
import { useState } from "preact/hooks";
import { logWorkout, planRecovery, showGoal, showLapses, showRelic, showWorkout } from "@/app/open.ts";
import { go } from "@/app/router.ts";
import { derived, settings, today } from "@/data/store.ts";
import { buildFeed, describeItem, type FeedItem, type FeedKind } from "@/domain/feed.ts";
import { dayIn, formatDay, formatTime } from "@/domain/time.ts";
import { Icon, type IconName } from "./Icon.tsx";
import { Empty, Xp } from "./parts.tsx";

const feed = computed(() => buildFeed(derived.value));

const ICONS: Record<FeedKind, IconName> = {
  workout: "log",
  record: "star",
  achievement: "relic",
  level: "spire",
  milestone: "peak",
  challenge: "blades",
  recovery: "moon",
  penalty: "hourglass",
  thaw: "frost",
};

const OPENS: Record<FeedKind, (item: FeedItem) => void> = {
  workout: (item) => void showWorkout(item.ref),
  record: (item) => void showWorkout(item.ref),
  achievement: (item) => void showRelic(item.ref),
  level: () => go("profile"),
  milestone: (item) => void showGoal("milestones", item.ref),
  challenge: (item) => void showGoal("challenges", item.ref),
  recovery: (item) => void planRecovery(item.ref),
  penalty: () => void showLapses(),
  thaw: () => void showLapses(),
};

const STEP = 40;

/** What happened, newest first, under the day it happened on. */
export function Activity({ limit, empty = false }: { limit?: number; empty?: boolean }) {
  const [shown, setShown] = useState(STEP);
  const all = feed.value;
  const items = all.slice(0, limit ?? shown);
  const { timeZone } = settings.value;
  if (!items.length) {
    return empty ? (
      <Empty
        icon="log"
        title="Nothing here yet"
        action={
          <button type="button" class="btn btn-stone" onClick={() => void logWorkout()}>
            Log your first workout
          </button>
        }
      >
        Workouts, records, achievements and levels will show up here as they happen.
      </Empty>
    ) : null;
  }
  const days: { day: string; items: FeedItem[] }[] = [];
  for (const item of items) {
    const day = dayIn(item.at, timeZone);
    const last = days[days.length - 1];
    if (last?.day === day) last.items.push(item);
    else days.push({ day, items: [item] });
  }
  return (
    <>
      <ol class="feed">
        {days.map(({ day, items: group }) => (
          <li key={`${day}${group[0]!.key}`}>
            <h3>{formatDay(day, today.value)}</h3>
            <ol>
              {group.map((item) => (
                <Row key={item.key} item={item} />
              ))}
            </ol>
          </li>
        ))}
      </ol>
      {limit === undefined && all.length > shown && (
        <button type="button" class="btn btn-stone btn-wide" onClick={() => setShown(shown + STEP * 2)}>
          Show older
        </button>
      )}
    </>
  );
}

function Row({ item }: { item: FeedItem }) {
  const { title, detail } = describeItem(item, derived.value);
  const { timeZone } = settings.value;
  return (
    <li>
      <button type="button" class="feed-row" data-kind={item.kind} onClick={() => OPENS[item.kind](item)}>
        <span class="feed-icon">
          <Icon name={ICONS[item.kind]} size={20} />
        </span>
        <span class="feed-text">
          <span>{title}</span>
          {detail && <span class="small quiet">{detail}</span>}
        </span>
        {item.xp !== null && item.xp !== 0 ? <Xp amount={item.xp} held={item.held} /> : item.kind === "level" || item.kind === "penalty" ? null : <time class="small quiet">{formatTime(item.at, timeZone)}</time>}
      </button>
    </li>
  );
}
