import { climb, mood } from "@/app/climb.ts";
import { editPlayer, logWorkout, showRelic } from "@/app/open.ts";
import { href } from "@/app/router.ts";
import { Avatar } from "@/avatar/Avatar.tsx";
import { shownIn, worn } from "@/avatar/state.ts";
import { markRecovery, unmarkRecovery } from "@/data/actions.ts";
import { achievements, derived, profile, progress, settings, sources, streaks, today, training } from "@/data/store.ts";
import { STAGES } from "@/domain/avatar.ts";
import { challengeState } from "@/domain/measure.ts";
import { dayNumber } from "@/domain/time.ts";
import { wornTitle } from "@/domain/titles.ts";
import { count, describeAmount, integer, streakUnit } from "@/domain/words.ts";
import { nextRank } from "@/domain/xp.ts";
import { HERO_VIEW, Spire } from "@/spire/Spire.tsx";
import { Activity } from "@/ui/Activity.tsx";
import { Arch } from "@/ui/Arch.tsx";
import { Figures } from "@/ui/Figures.tsx";
import { GoalLine, openGoals } from "@/ui/goals.tsx";
import { Icon } from "@/ui/Icon.tsx";
import { Niche } from "@/ui/Niche.tsx";
import { Slits } from "@/ui/parts.tsx";
import { Relic } from "@/ui/Relic.tsx";
import { failed, toast } from "@/ui/toast.tsx";
import { Watch } from "./Watch.tsx";
import "./dashboard.css";

export default function Dashboard() {
  return (
    <>
      <Hero />
      <div class="page dash">
        <Watch />
        <Numbers />
        <div class="dash-columns">
          <section aria-labelledby="activity">
            <div class="section-head">
              <h2 class="display" id="activity">
                Recent activity
              </h2>
              {sources.value.workouts.length > 0 && (
                <a class="link" href={href("profile", "history")}>
                  Full history
                </a>
              )}
            </div>
            <Activity limit={9} empty />
          </section>
          <div class="dash-side">
            <Goals />
            <Relics />
          </div>
        </div>
      </div>
    </>
  );
}

function Hero() {
  const { xp, ranks } = settings.value;
  const { level, share } = climb.value;
  return (
    <section class="hero" data-mood={mood.value} aria-label="Player">
      <div class="hero-scene" style={{ "--glow": level > 1 ? "1" : String(share) }}>
        <Spire level={level} share={share} ranks={xp.on ? ranks : NO_RANKS} view={HERO_VIEW} label={xp.on} />
        <Avatar mode="hero" />
      </div>
      <div class="hero-text">
        <Player />
        {xp.on ? <Level /> : <Count />}
        <Actions />
      </div>
    </section>
  );
}
const NO_RANKS: never[] = [];

function Player() {
  const { name, crest, motto } = profile.value;
  const title = wornTitle(derived.value);
  return (
    <header class="player">
      <a class="crest" href={href("profile")} aria-label="Player profile">
        <Arch state="crest">
          <Relic glyph={crest} metal="epic" />
        </Arch>
      </a>
      <div>
        <h1 class="display">
          {name || "Player"}
          <button type="button" class="btn btn-bare btn-icon" onClick={() => void editPlayer()} aria-label="Edit name, title and crest" title="Edit name, title and crest">
            <Icon name="edit" size={19} />
          </button>
        </h1>
        {title && <p class="player-title display">{title}</p>}
        {motto && <p class="player-motto">{motto}</p>}
      </div>
    </header>
  );
}

function Level() {
  const { level, into, need, total, held, frozen } = progress.value;
  const { ranks } = settings.value;
  const next = nextRank(level, ranks);
  return (
    <div class="level">
      <p class="level-number display">
        <span>Level</span> <b>{level}</b>
      </p>
      <Slits tall share={into / need} label={`Progress to level ${level + 1}`} />
      <dl class="level-facts numbers">
        <div>
          <dt>To level {level + 1}</dt>
          <dd>{integer(need - into)} XP</dd>
        </div>
        <div>
          <dt>Total</dt>
          <dd>{integer(total)} XP</dd>
        </div>
        <div>
          <dt>Rank</dt>
          <dd>{derived.value.rank.name}</dd>
        </div>
        {next && (
          <div class="level-next">
            <dt>Next rank</dt>
            <dd>
              {next.name}, level {next.level}
            </dd>
          </div>
        )}
        {shownIn("main") && (
          <div>
            <dt>Avatar</dt>
            <dd>{STAGES[worn.value.worn.stage]!.name}</dd>
          </div>
        )}
      </dl>
      {frozen > 0 && (
        <p class="level-frozen">
          <Icon name="frost" size={20} />
          Progress is frozen. Train on {count(frozen, "more day", "more days")} to release it{held > 0 ? ` with ${integer(held)} XP` : ""}.
        </p>
      )}
    </div>
  );
}

function Count() {
  const workouts = training.value.workouts.length;
  return (
    <div class="level">
      <p class="level-number display">
        <span>{workouts === 1 ? "Workout" : "Workouts"}</span> <b>{integer(workouts)}</b>
      </p>
      <p class="quiet">Every window in the spire is one of them.</p>
    </div>
  );
}

function Actions() {
  const now = today.value;
  const number = dayNumber(now);
  const trained = training.value.byDay.has(number);
  const resting = derived.value.recovery.has(number);
  const mark = () =>
    markRecovery(now).then(() => toast("Today is a recovery day.", { about: "recovery", action: { label: "Undo", run: () => void unmarkRecovery(now).catch(failed) } }), failed);
  return (
    <div class="hero-actions">
      <button type="button" class="btn btn-lit" onClick={() => void logWorkout()}>
        <Icon name="plus" />
        Log workout
      </button>
      {!trained && (
        <button type="button" class="btn btn-stone" aria-pressed={resting} onClick={() => void (resting ? unmarkRecovery(now).catch(failed) : mark())}>
          <Icon name={resting ? "check" : "moon"} />
          Recovery day
        </button>
      )}
    </div>
  );
}

function Numbers() {
  const { achievements: relics, challenges, streak } = settings.value;
  const longest = streaks.value.longest?.length ?? 0;
  const { workouts, days, records } = training.value;
  const known = new Set(achievements.value.map((one) => one.id));
  const unlocked = sources.value.unlocks.filter((unlock) => known.has(unlock.id)).length;
  const active = sources.value.challenges.filter((one) => challengeState(one, today.value) === "active").length;
  const plural = (value: number, one: string, many: string) => (value === 1 ? one : many);
  return (
    <Figures
      items={[
        { to: href("log"), value: integer(workouts.length), label: plural(workouts.length, "Workout", "Workouts") },
        { to: href("stats"), value: integer(days.length), label: plural(days.length, "Training day", "Training days") },
        relics.on && { to: href("achievements"), value: integer(unlocked), small: `of ${known.size}`, label: "Achievements" },
        { to: href("stats", "records"), value: integer(records.length), label: plural(records.length, "Personal record", "Personal records") },
        challenges.on && { to: href("challenges"), value: integer(active), label: plural(active, "Active challenge", "Active challenges") },
        streak.on && { to: href("stats", "streaks"), value: integer(longest), label: `Longest streak, ${streakUnit(settings.value, longest)}` },
      ]}
    />
  );
}

function Goals() {
  const { milestones, challenges } = settings.value;
  if (!milestones.on && !challenges.on) return null;
  const goals = openGoals();
  return (
    <section aria-labelledby="goals">
      <div class="section-head">
        <h2 class="display" id="goals">
          In progress
        </h2>
        {goals.length > 3 && (
          <a class="link" href={href(milestones.on ? "milestones" : "challenges")}>
            See all {goals.length}
          </a>
        )}
      </div>
      {goals.length ? (
        <div class="rows">
          {goals.slice(0, 3).map((goal) => (
            <GoalLine key={goal.id} goal={goal} />
          ))}
        </div>
      ) : (
        <p class="quiet">
          Nothing set. If you want something to aim for, create a {milestones.on && <a class="link" href={href("milestones")}>milestone</a>}
          {milestones.on && challenges.on && " or a "}
          {challenges.on && <a class="link" href={href("challenges")}>challenge</a>}.
        </p>
      )}
    </section>
  );
}

/** The latest three, and the one that is closest. */
function Relics() {
  if (!settings.value.achievements.on) return null;
  const all = new Map(achievements.value.map((one) => [one.id, one]));
  const { unlocks } = sources.value;
  const recent = [...unlocks]
    .sort((a, b) => (a.at < b.at ? 1 : -1))
    .flatMap((unlock) => all.get(unlock.id) ?? [])
    .slice(0, 3);
  const unlocked = new Set(unlocks.map((unlock) => unlock.id));
  let nearest: { id: string; share: number } | null = null;
  for (const one of achievements.value) {
    if (unlocked.has(one.id)) continue;
    const share = derived.value.achievement(one)?.share ?? 0;
    if (!nearest || share > nearest.share) nearest = { id: one.id, share };
  }
  const next = nearest && all.get(nearest.id);
  return (
    <section aria-labelledby="relics">
      <div class="section-head">
        <h2 class="display" id="relics">
          {recent.length > 0 ? "Latest achievements" : "Next achievement"}
        </h2>
        <a class="link" href={href("achievements")}>
          See all
        </a>
      </div>
      <ul class="relic-row">
        {recent.map((one) => (
          <li key={one.id}>
            <button type="button" onClick={() => void showRelic(one.id)}>
              <Niche glyph={one.glyph} rarity={one.rarity} unlocked />
              <span>{one.name}</span>
            </button>
          </li>
        ))}
        {next && (
          <li key={next.id} class="relic-next">
            <button type="button" onClick={() => void showRelic(next.id)}>
              <Niche glyph={next.glyph} rarity={next.rarity} unlocked={false} />
              <span>{next.name}</span>
              {next.measure && <span class="small quiet">{describeAmount(next.measure, derived.value.achievement(next)!.amount, settings.value)}</span>}
            </button>
          </li>
        )}
      </ul>
    </section>
  );
}
