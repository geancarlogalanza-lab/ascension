import type { ComponentType } from "preact";
import { useEffect, useRef } from "preact/hooks";
import { LIGHTS, STONES } from "@/app/look.ts";
import { detail, href } from "@/app/router.ts";
import { settings } from "@/data/store.ts";
import type { Settings as Rules } from "@/domain/types.ts";
import { count } from "@/domain/words.ts";
import { Icon, type IconName } from "@/ui/Icon.tsx";
import { PageHead } from "@/ui/parts.tsx";
import { Data } from "./Data.tsx";
import { Experience } from "./Experience.tsx";
import { Levels } from "./Levels.tsx";
import { Announcements, AvatarSettings, InPlay, Inactivity, Look, Recovery, Sound, Streaks, Units } from "./sections.tsx";
import "./settings.css";

type Entry = { id: string; name: string; icon: IconName; view: ComponentType; now: (rules: Rules) => string };

const onOff = (on: boolean) => (on ? "On" : "Off");
const latest = <T,>(rules: T[]): T => rules[rules.length - 1]!;

const GROUPS: { name: string; entries: Entry[] }[] = [
  {
    name: "The game",
    entries: [
      {
        id: "play",
        name: "In play",
        icon: "levers",
        view: InPlay,
        now: ({ xp, achievements, milestones, challenges, streak, inactivity, avatar }) => {
          const off = [xp.on, achievements.on, milestones.on, challenges.on, streak.on, latest(inactivity).on, avatar.show !== "off"].filter((on) => !on).length;
          return off ? `${count(off, "part", "parts")} switched off` : "Every part is on";
        },
      },
      { id: "xp", name: "Experience", icon: "star", view: Experience, now: ({ xp }) => (xp.on ? `${latest(xp.rules).workout} for a workout` : "Off") },
      { id: "levels", name: "Levels and ranks", icon: "spire", view: Levels, now: ({ xp, ranks }) => (xp.on ? count(ranks.length, "rank", "ranks") : "Off") },
      { id: "achievements", name: "Achievements", icon: "relic", view: Announcements, now: ({ achievements }) => onOff(achievements.on) },
      { id: "streaks", name: "Streaks", icon: "flame", view: Streaks, now: ({ streak }) => (!streak.on ? "Off" : streak.mode === "weeks" ? `${count(streak.perWeek, "day", "days")} a week` : `Up to ${count(streak.gap, "day", "days")} off`) },
      { id: "inactivity", name: "Inactivity penalty", icon: "hourglass", view: Inactivity, now: ({ inactivity }) => (latest(inactivity).on ? `After ${count(latest(inactivity).threshold, "day", "days")}` : "Off") },
      { id: "recovery", name: "Recovery days", icon: "moon", view: Recovery, now: ({ inactivity }) => (latest(inactivity).recovery === "pause" ? "Pause the count" : "Restart the count") },
    ],
  },
  {
    name: "The app",
    entries: [
      { id: "avatar", name: "Avatar", icon: "hood", view: AvatarSettings, now: ({ avatar }) => ({ everywhere: "On every main page", main: "Dashboard and profile", off: "Off" })[avatar.show] },
      { id: "look", name: "Look and motion", icon: "lamp", view: Look, now: ({ look }) => `${LIGHTS.find((one) => one.id === look.light)?.name ?? "Gold"} on ${(STONES.find((one) => one.id === look.stone)?.name ?? "Basalt").toLowerCase()}` },
      { id: "sound", name: "Sound", icon: "sound", view: Sound, now: ({ sound }) => onOff(sound.on) },
      { id: "units", name: "Units and dates", icon: "calendar", view: Units, now: ({ unit, weekStart }) => `${unit}, weeks start on ${weekStart ? "Monday" : "Sunday"}` },
      { id: "data", name: "Your data", icon: "box", view: Data, now: () => "Backup, restore, reset" },
    ],
  },
];
const ENTRIES = GROUPS.flatMap((group) => group.entries);

/** Wide screens show the list next to a section. A phone shows one of the two. */
export default function Settings() {
  const chosen = ENTRIES.find((entry) => entry.id === detail.value);
  const { view: View, id } = chosen ?? ENTRIES[0]!;
  const rules = settings.value;
  const body = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    scrollTo({ top: 0, behavior: "instant" });
    if (chosen) body.current?.querySelector<HTMLElement>("#section")?.focus({ preventScroll: true });
  }, [chosen?.id]);
  return (
    <div class="page settings" data-open={chosen ? "" : undefined}>
      <PageHead title="Settings" note="Every rule here is yours to change." />
      <div class="settings-columns">
        <nav class="settings-nav" aria-label="Settings">
          {GROUPS.map((group) => (
            <div key={group.name}>
              <h2>{group.name}</h2>
              <ul>
                {group.entries.map((entry) => (
                  <li key={entry.id}>
                    <a href={href("settings", entry.id)} aria-current={entry.id === id ? "page" : undefined}>
                      <Icon name={entry.icon} />
                      <span>
                        {entry.name}
                        <span class="small">{entry.now(rules)}</span>
                      </span>
                      <Icon name="right" size={19} />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
        <div class="settings-body" ref={body}>
          <a class="link settings-back" href={href("settings")}>
            All settings
          </a>
          <View key={id} />
        </div>
      </div>
    </div>
  );
}
