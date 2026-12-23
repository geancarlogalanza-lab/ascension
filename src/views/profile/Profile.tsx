import { useEffect, useRef } from "preact/hooks";
import { mood } from "@/app/climb.ts";
import { editPlayer } from "@/app/open.ts";
import { detail, href } from "@/app/router.ts";
import { Avatar } from "@/avatar/Avatar.tsx";
import { shownIn } from "@/avatar/state.ts";
import { saveProfile } from "@/data/actions.ts";
import { derived, profile, progress, settings, today } from "@/data/store.ts";
import { dayIn, formatDate, formatShort } from "@/domain/time.ts";
import { titlesOf, wornTitle, type Title } from "@/domain/titles.ts";
import type { Rank } from "@/domain/types.ts";
import { integer } from "@/domain/words.ts";
import { xpAtLevel, type Progress } from "@/domain/xp.ts";
import { Activity } from "@/ui/Activity.tsx";
import { Arch } from "@/ui/Arch.tsx";
import { Icon } from "@/ui/Icon.tsx";
import { Slits } from "@/ui/parts.tsx";
import { Relic } from "@/ui/Relic.tsx";
import { failed, toast } from "@/ui/toast.tsx";
import { Growth, Moves, Stages } from "./AvatarPanel.tsx";
import { openTitle } from "./TitleSheet.tsx";
import "./profile.css";

export default function Profile() {
  const history = useRef<HTMLElement>(null);
  const toHistory = detail.value === "history";
  useEffect(() => {
    if (toHistory) history.current?.scrollIntoView();
  }, [toHistory]);
  const { xp, achievements } = settings.value;
  return (
    <div class="page">
      <Herald />
      {shownIn("main") && (
        <>
          <Moves />
          <Stages />
        </>
      )}
      {(xp.on || achievements.on) && (
        <div class="profile-columns">
          {xp.on && <Ranks />}
          <div class="profile-side">
            {xp.on && <Sources />}
            {achievements.on && <Titles />}
          </div>
        </div>
      )}
      <section class="profile-history" aria-labelledby="history" ref={history}>
        <h2 class="display" id="history">
          Full history
        </h2>
        <Activity empty />
      </section>
    </div>
  );
}

/* ------------------------------------------------------------------ who you are */

function Herald() {
  const { name, crest, motto, createdAt } = profile.value;
  const { xp, timeZone } = settings.value;
  const { level, into, need, total } = progress.value;
  const title = wornTitle(derived.value);
  const stage = shownIn("main");
  return (
    <header class="herald" data-mood={mood.value} data-avatar={stage || undefined}>
      {stage && <Stage />}
      <Arch state="crest" class="herald-gate">
        <Relic glyph={crest} metal="epic" />
      </Arch>
      <div class="herald-text">
        <h1 class="display">{name || "Player"}</h1>
        {title && <p class="display herald-title">{title}</p>}
        {motto && <p class="herald-motto">{motto}</p>}
        <p class="small quiet">Climbing since {formatDate(dayIn(createdAt, timeZone))}</p>
        <button type="button" class="btn btn-stone" onClick={() => void editPlayer()}>
          <Icon name="edit" size={20} />
          Edit profile
        </button>
      </div>
      {xp.on && (
        <div class="herald-level">
          <p class="display">
            Level <b>{level}</b>
          </p>
          <Slits tall share={into / need} label={`Progress to level ${level + 1}`} />
          <p class="numbers quiet">
            {integer(into)} of {integer(need)} XP to level {level + 1}. {integer(total)} in total.
          </p>
        </div>
      )}
      {stage && <Growth />}
    </header>
  );
}

/** The avatar at its largest, in a gate of the spire. */
const Stage = () => (
  <div class="herald-stage">
    <svg viewBox="0 0 440 560" aria-hidden="true">
      <defs>
        <linearGradient id="gate-air" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="var(--moon)" />
          <stop offset="1" stop-color="var(--ground)" />
        </linearGradient>
        <radialGradient id="gate-glow" cx="0.5" cy="1" r="0.62">
          <stop offset="0" stop-color="var(--lit-3)" stop-opacity="0.34" />
          <stop offset="1" stop-color="var(--lit-3)" stop-opacity="0" />
        </radialGradient>
      </defs>
      {[4.3, 3.82, 3.4].map((size, i) => (
        <path key={size} class={`gate-${i}`} transform={`translate(220 548) scale(${size}) translate(-50 -127)`} d="M1 127V50Q1 20 50 1 99 20 99 50V127Z" vector-effect="non-scaling-stroke" />
      ))}
      <path fill="url(#gate-glow)" transform="translate(220 548) scale(3.4) translate(-50 -127)" d="M1 127V50Q1 20 50 1 99 20 99 50V127Z" />
      <path class="gate-step" d="M0 546H440V560H0Z" />
    </svg>
    <Avatar mode="portrait" />
  </div>
);

/** Wearing the rank you hold now means following it, so it changes by itself on the way up. */
const wear = (title: Title) => {
  const { titleId } = profile.peek();
  const next = title.rank && title.rank.id === derived.peek().rank.id ? null : title.id;
  if (next === titleId) return;
  saveProfile({ titleId: next }).then(
    () => toast(next === null ? `You wear your rank again. It is ${title.text} now.` : `You are now known as ${title.text}.`, { about: "title", action: { label: "Undo", run: () => void saveProfile({ titleId }).catch(failed) } }),
    failed,
  );
};

const isWorn = (title: Title): boolean => {
  const { titleId } = profile.value;
  const followsRank = !titleId || !titlesOf(derived.value).some((one) => one.id === titleId && one.unlocked);
  return followsRank ? title.rank?.id === derived.value.rank.id : title.id === titleId;
};

function TitleEnd({ title }: { title: Title }) {
  if (!title.unlocked) return <Icon name="lock" size={19} />;
  return isWorn(title) ? (
    <span class="worn">
      <Icon name="check" size={18} />
      Wearing
    </span>
  ) : (
    <span class="wear">Wear</span>
  );
}

const pick = (title: Title) => (title.unlocked ? wear(title) : openTitle(title));

/* ------------------------------------------------------------------ ranks, as a tower */

/** One window per level between two ranks. A very long stretch lets a window stand for several. */
const MOST = 30;
const ACROSS = 3;

function Stretch({ from, to, level }: { from: number; to: number; level: number }) {
  const levels = to - from;
  const windows = Math.min(MOST, levels);
  const lit = Math.floor((Math.min(Math.max(level - from, 0), levels) / levels) * windows);
  const rows = Math.ceil(windows / ACROSS);
  const paths = ["", ""];
  for (let i = 0; i < windows; i++) {
    const row = Math.floor(i / ACROSS);
    const inRow = Math.min(ACROSS, windows - row * ACROSS);
    const x = 30 + ((i % ACROSS) - (inRow - 1) / 2) * 15 - 3.5;
    const y = (rows - row) * 16 - 2;
    paths[i < lit ? 0 : 1] += `M${x} ${y}v-6.5q0-3 3.5-5.5q3.5 2.5 3.5 5.5v6.5z`;
  }
  return (
    <svg class="stretch" width="60" height={rows * 16} aria-hidden="true">
      <path class="stretch-dark" d={paths[1]} />
      <path class="stretch-lit" d={paths[0]} />
    </svg>
  );
}

function rankNote(rank: Rank, now: Rank, { level, total, levelUps }: Progress): string {
  if (rank.level <= level) {
    const day = rank.level > 1 && levelUps.find((up) => up.level >= rank.level)?.day;
    if (rank.id === now.id) return day ? `Your rank since ${formatShort(day, today.value)}` : "Your rank now";
    return day ? `Reached ${formatShort(day, today.value)}` : "From the start";
  }
  return `${integer(xpAtLevel(rank.level, settings.value.levels) - total)} XP to go`;
}

function Ranks() {
  const { ranks } = settings.value;
  const now = derived.value.rank;
  const { level } = progress.value;
  const titles = new Map(titlesOf(derived.value).map((title) => [title.id, title]));
  return (
    <section aria-labelledby="ranks">
      <div class="section-head">
        <h2 class="display" id="ranks">
          Ranks
        </h2>
        <a class="link" href={href("settings", "levels")}>
          Change ranks
        </a>
      </div>
      <p class="quiet small ranks-note">Every window is a level. Pick a rank you have reached to wear its name.</p>
      <ol class="ranks">
        {[...ranks].reverse().map((rank, i, all) => {
          const below = all[i + 1];
          const title = titles.get(`rank:${rank.id}`)!;
          return (
            <li key={rank.id} data-state={rank.id === now.id ? "now" : rank.level <= level ? "reached" : "locked"}>
              <button type="button" onClick={() => pick(title)} aria-label={`${rank.name}, level ${rank.level}. ${rankNote(rank, now, progress.value)}. ${title.unlocked ? (isWorn(title) ? "Wearing it" : "Wear it") : "Locked, preview it"}`}>
                <Arch>
                  <span class="numbers">{rank.level}</span>
                </Arch>
                <span class="rank-text">
                  <span class="display">{rank.name}</span>
                  <span class="small quiet">{rankNote(rank, now, progress.value)}</span>
                </span>
                <TitleEnd title={title} />
              </button>
              {below && <Stretch from={below.level} to={rank.level} level={level} />}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/* ------------------------------------------------------------------ titles from achievements */

function Titles() {
  const titles = titlesOf(derived.value)
    .filter((title) => title.achievement)
    .sort((a, b) => Number(b.unlocked) - Number(a.unlocked));
  return (
    <section aria-labelledby="titles">
      <div class="section-head">
        <h2 class="display" id="titles">
          Titles
        </h2>
      </div>
      {titles.length ? (
        <ul class="titles">
          {titles.map((title) => (
            <li key={title.id}>
              <button type="button" onClick={() => pick(title)} data-locked={!title.unlocked || undefined}>
                <span class="rank-text">
                  <span class="display">{title.text}</span>
                  <span class="small quiet">{title.unlocked ? `From ${title.achievement!.name}` : title.requirement}</span>
                </span>
                <TitleEnd title={title} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p class="quiet">
          Some achievements come with a title.{" "}
          <a class="link" href={href("achievements")}>
            See achievements
          </a>
        </p>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ where the XP came from */

const SOURCES: [keyof Progress["bySource"], string][] = [
  ["workout", "Workouts"],
  ["achievement", "Achievements"],
  ["record", "Personal records"],
  ["milestone", "Milestones"],
  ["challenge", "Challenges"],
];

function Sources() {
  const { bySource, held } = progress.value;
  const rows = SOURCES.map(([id, name]) => ({ id, name, amount: bySource[id] })).sort((a, b) => b.amount - a.amount);
  const most = Math.max(1, rows[0]!.amount);
  return (
    <section aria-labelledby="sources">
      <div class="section-head">
        <h2 class="display" id="sources">
          Experience by source
        </h2>
        <a class="link" href={href("settings", "xp")}>
          Change values
        </a>
      </div>
      <dl class="sources">
        {rows.map(({ id, name, amount }) => (
          <div key={id}>
            <dt>{name}</dt>
            <dd class="numbers">{integer(amount)}</dd>
            <Slits share={amount / most} label={`${name}, ${integer(amount)} XP`} />
          </div>
        ))}
      </dl>
      {bySource.penalty < 0 && <p class="small quiet">Inactivity penalties took {integer(-bySource.penalty)} XP.</p>}
      {held > 0 && <p class="small quiet">{integer(held)} XP is waiting for the freeze to lift.</p>}
    </section>
  );
}
