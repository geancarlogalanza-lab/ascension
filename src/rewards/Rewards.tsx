import { useSignalEffect } from "@preact/signals";
import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import { motion } from "@/app/look.ts";
import { showRelic } from "@/app/open.ts";
import { Avatar } from "@/avatar/Avatar.tsx";
import { tell } from "@/avatar/cues.ts";
import { shownIn } from "@/avatar/state.ts";
import { news, profile } from "@/data/store.ts";
import { appearanceAt, FORM_NAMES, type Appearance } from "@/domain/avatar.ts";
import { integer } from "@/domain/words.ts";
import { nextRank } from "@/domain/xp.ts";
import { RATIO, type View } from "@/spire/geometry.ts";
import { Spire } from "@/spire/Spire.tsx";
import { Guard } from "@/ui/Guard.tsx";
import { RARITY_NAMES } from "@/ui/metal.ts";
import { Blades, Niche, Summit } from "@/ui/Niche.tsx";
import { Slits, Xp } from "@/ui/parts.tsx";
import { toast } from "@/ui/toast.tsx";
import { Embers } from "./embers.tsx";
import { give, waiting } from "./rehearse.ts";
import { answerTo, sentences, toShow, type Show, type Spoil } from "./show.ts";
import { play } from "./sound.ts";
import "./rewards.css";

/** Watches what was saved, and shows what it earned. Pages know nothing about any of this. */
export default function Rewards() {
  useSignalEffect(() => {
    const fresh = news.value;
    if (!fresh.length) return;
    news.value = [];
    for (const { outcome, after } of fresh) {
      const show = toShow(outcome, after);
      const what = answerTo(outcome, after, show);
      if (what) tell(what);
      if (!show) continue;
      if (show.climb || show.spoils.length || show.gain) give(show);
      else {
        announce(show);
        play("unlock");
      }
    }
  });
  const next = waiting.value[0];
  if (!next) return null;
  const done = () => {
    waiting.value = waiting.peek().filter((one) => one.id !== next.id);
    announce(next.show);
  };
  return (
    <Guard key={next.id} onFault={done}>
      {next.show.climb || next.show.spoils.length ? <Rite show={next.show} done={done} /> : <Ribbon show={next.show} done={done} />}
    </Guard>
  );
}

/** One line for each achievement, once nothing else is on the screen. */
function announce({ notices }: Show): void {
  for (const relic of notices) toast(`Achievement unlocked, ${relic.name}.`, { seconds: 7, action: { label: "See it", run: () => void showRelic(relic.id) } });
}

/** False at first, then true, so a change has something to move from. */
function useLater(after: number): boolean {
  const [there, setThere] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setThere(true), after);
    return () => clearTimeout(timer);
  }, []);
  return there;
}

function GainLine({ show, after }: { show: Show; after: number }) {
  const there = useLater(after);
  const { share } = show.gain!;
  return (
    <div class="gain-line">
      <Slits share={there ? share.to : share.from} label={`Progress to level ${show.level + 1}`} />
      <span>Level {show.level}</span>
    </div>
  );
}

const Parts = ({ show }: { show: Show }) =>
  show.gain && show.gain.parts.length > 1 ? (
    <ul class="gain-parts">
      {show.gain.parts.map(({ text, amount }) => (
        <li key={text}>
          {text} <Xp amount={amount} />
        </li>
      ))}
    </ul>
  ) : null;

/* ------------------------------------------------------------------ plain XP: a moment at the top of the screen */

const STAYS = 3600;

function Ribbon({ show, done }: { show: Show; done: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const [leaving, setLeaving] = useState(false);
  const gain = show.gain!;
  const crowded = waiting.value.length > 1;
  useLayoutEffect(() => {
    host.current!.showPopover();
    play("xp");
    const timer = setTimeout(() => setLeaving(true), STAYS + show.gain!.parts.length * 400);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!leaving && !crowded) return;
    const timer = setTimeout(done, crowded ? 0 : 260);
    return () => clearTimeout(timer);
  }, [leaving, crowded]);
  return (
    <div class="ribbon" ref={host} popover="manual" role="status" data-leaving={leaving || undefined} data-held={gain.held || undefined} data-mood={gain.held ? "frozen" : undefined} onClick={() => setLeaving(true)}>
      <p class="ribbon-amount">
        <b class="display">+{integer(gain.amount)}</b> XP
      </p>
      <GainLine show={show} after={350} />
      {gain.parts.length > 1 ? <Parts show={show} /> : gain.parts[0]!.text !== "Workout" && <p class="small quiet">{gain.parts[0]!.text}</p>}
      {show.notes.length > 0 && <p class="small">{sentences(show.notes)}</p>}
      {!gain.held && <Embers bursts={[{ count: 26, x: 0.5, y: 0.6, width: 0.7, delay: 0.35, rise: 60 }]} />}
    </div>
  );
}

/* ------------------------------------------------------------------ a new level, and what was unlocked */

function Rite({ show, done }: { show: Show; done: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const stages = [...(show.climb ? ["climb" as const] : []), ...(show.spoils.length ? ["spoils" as const] : [])];
  const [at, setAt] = useState(0);
  const since = useRef(0);
  const leaving = useRef(false);
  const stage = stages[at]!;

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    void element.offsetHeight;
    element.dataset.shown = "";
  }, []);
  useLayoutEffect(() => {
    since.current = performance.now();
    play(stage === "climb" ? "level" : show.spoils.some((spoil) => spoil.kind === "achievement") ? "unlock" : "goal");
    dialog.current!.querySelector<HTMLElement>(".btn")!.focus({ preventScroll: true });
  }, [stage]);

  const next = () => {
    // The second tap of a double tap on "Log workout" must not skip the reward.
    if (leaving.current || performance.now() - since.current < 500) return;
    if (at + 1 < stages.length) return setAt(at + 1);
    leaving.current = true;
    delete dialog.current!.dataset.shown;
    setTimeout(() => {
      dialog.current?.close();
      done();
    }, 240);
  };
  return (
    <dialog
      ref={dialog}
      class="rite"
      aria-label={stage === "climb" ? `Level ${show.climb!.to}` : "Unlocked"}
      onClick={next}
      onCancel={(event) => {
        event.preventDefault();
        next();
      }}
    >
      {stage === "climb" ? <Climb show={show} /> : <Spoils show={show} />}
    </dialog>
  );
}

/** Looking up at the floor you just reached. */
const RITE_VIEW: View = { width: 800, height: 900, cx: 400, vy: -330, foot: 392, spread: 0.2 };
/** Climbing further than this in one go would only take longer. */
const MOST_FLOORS = 6;

function Climb({ show }: { show: Show }) {
  const { from, to, rank } = show.climb!;
  const floors = Math.min(MOST_FLOORS, to - from);
  const arrived = useLater(motion.value === "full" ? 1300 : 200);
  const ahead = nextRank(to, show.ranks);
  const look = appearanceAt(to, show.ranks);
  return (
    <>
      <div class="rite-scene">
        <div class="rite-moon" />
        <div class="rite-dawn" />
        <div class="rite-climb" style={{ "--start": String(RATIO ** floors), "--from-y": `${(RITE_VIEW.vy / RITE_VIEW.height) * 100}%` }}>
          <Spire level={to} share={arrived ? (show.gain?.share.to ?? 0) : 0} ranks={show.ranks} view={RITE_VIEW} above={14} below={3 + floors} />
        </div>
        <Avatar mode="rite" ascendTo={look} />
        <Embers bursts={[{ count: 50, x: 0.5, y: 0.46, width: 0.34, height: 0.06, delay: 1.2, rise: 170 }, { count: 24, x: 0.5, y: 0.62, width: 0.5, delay: 1.35, rise: 110 }]} />
      </div>
      <div class="rite-text">
        <p class="rite-level display">
          <span>Level</span>
          <span class="rite-number">
            <b class="rite-old" aria-hidden="true">
              {from}
            </b>
            <b class="rite-new">{to}</b>
          </span>
        </p>
        <div class="rite-rest">
          {rank && (
            <p class="rite-rank">
              Your rank is now <span class="display">{rank.name}</span>
            </p>
          )}
          {newForm(appearanceAt(from, show.ranks), look) && <p>Your avatar has a new form, the {FORM_NAMES[look.form]!.toLowerCase()}.</p>}
          {show.gain && (
            <p>
              <Xp amount={show.gain.amount} />
            </p>
          )}
          <p class="quiet">
            Up from level {from}
            {!rank && ahead ? `, ${ahead.level - to} more to ${ahead.name}` : ""}
          </p>
          <Parts show={show} />
          {show.notes.length > 0 && <p class="small quiet">{sentences(show.notes)}</p>}
          <button type="button" class="btn btn-lit">
            Continue
          </button>
          {show.rehearsal && <p class="small quiet">Only a preview. Your level has not changed.</p>}
        </div>
      </div>
    </>
  );
}

/** Players who chose to keep an earlier form, or no avatar at all, are not told about a new one here. */
const newForm = (before: Appearance, now: Appearance): boolean => now.form > before.form && shownIn("main") && profile.peek().avatar.form === null;

const MOST_SPOILS = 6;
const WORTH = { milestone: "Milestone reached", challenge: "Challenge completed" };

function Spoils({ show }: { show: Show }) {
  const shown = show.spoils.slice(0, MOST_SPOILS);
  const rest = show.spoils.length - shown.length;
  const { gain } = show;
  // When all of the XP came from one thing, the total below already says it.
  const total = Boolean(gain && !show.climb && gain.parts.length === 1);
  return (
    <div class="spoils">
      <ul data-count={shown.length}>
        {shown.map((spoil, i) => (
          <li key={spoil.id} style={{ "--i": String(i) }}>
            <Prize spoil={spoil} />
            <h2 class="display">{spoil.name}</h2>
            {shown.length < 4 && spoil.words && <p class="spoil-words">{spoil.words}</p>}
            <p class="small quiet spoil-worth">
              {spoil.kind === "achievement" ? `${RARITY_NAMES[spoil.rarity]} achievement` : WORTH[spoil.kind]}
              {spoil.xp > 0 && !total && <Xp amount={spoil.xp} />}
            </p>
            {spoil.title && (
              <p class="small quiet">
                With the title <span class="display spoil-title">{spoil.title}</span>
              </p>
            )}
          </li>
        ))}
      </ul>
      <Embers bursts={[{ count: shown.length === 1 ? 46 : 70, x: 0.5, y: 0.42, width: shown.length === 1 ? 0.18 : 0.6, height: 0.1, delay: 0.55, rise: 120 }]} />
      <div class="spoils-foot">
        {rest > 0 && <p class="quiet">And {rest} more in your collection.</p>}
        {gain && !show.climb && (
          <div class="spoils-gain" data-mood={gain.held ? "frozen" : undefined}>
            <Xp amount={gain.amount} held={gain.held} />
            <GainLine show={show} after={1000} />
          </div>
        )}
        {!show.climb && show.notes.length > 0 && <p class="small quiet">{sentences(show.notes)}</p>}
        <button type="button" class="btn btn-lit">
          Continue
        </button>
      </div>
    </div>
  );
}

/** Each kind arrives in its own way: a relic is lit, the sun rises on a milestone, blades cross. */
function Prize({ spoil: { kind, glyph, rarity } }: { spoil: Spoil }) {
  return (
    <span class="prize">
      {kind === "achievement" ? (
        <>
          <Niche glyph={glyph} rarity={rarity} unlocked={false} />
          <Niche glyph={glyph} rarity={rarity} unlocked class="prize-lit" />
        </>
      ) : kind === "milestone" ? (
        <Summit />
      ) : (
        <Blades />
      )}
      <i class="prize-flash" data-kind={kind} />
    </span>
  );
}
