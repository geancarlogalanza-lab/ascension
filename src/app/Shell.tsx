import { useEffect } from "preact/hooks";
import { inactivity, profile, progress, settings } from "@/data/store.ts";
import { Icon } from "@/ui/Icon.tsx";
import { Slits } from "@/ui/parts.tsx";
import { Relic } from "@/ui/Relic.tsx";
import { anySheetOpen, openSheet, SheetFrame, useSheet } from "@/ui/sheet.tsx";
import { logWorkout } from "./open.ts";
import { href, openRoutes, PAGES, type Route } from "./router.ts";
import { inSample, leaveSample } from "./sample.ts";

/** The arch behind the log button on phones. */
const ARCH = "M2 65V31Q2 15 31 2 60 15 60 31V65Z";

export function Side({ here }: { here: Route }) {
  return (
    <aside class="side">
      <a class="wordmark display" href={href("")} aria-label="Ascension, go to the dashboard">
        <Icon name="spire" size={28} />
        <span>Ascension</span>
      </a>
      <button type="button" class="btn btn-stone side-log" onClick={() => void logWorkout()} aria-label="Log workout" aria-keyshortcuts="n" title="Shortcut: press N">
        <Icon name="plus" />
        <span>Log workout</span>
      </button>
      <nav aria-label="Main">
        <ul>
          {openRoutes.value.map((name) => (
            <li key={name}>
              <a href={href(name)} aria-current={name === here ? "page" : undefined}>
                <Icon name={PAGES[name].icon} />
                <span>{PAGES[name].name}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>
      {here !== "" && settings.value.xp.on && <SideLevel />}
    </aside>
  );
}

function SideLevel() {
  const { level, into, need } = progress.value;
  const { state, lapse } = inactivity.value.now;
  return (
    <a class="side-level" href={href("profile")} data-mood={state === "lapsed" && lapse?.rule.dormant.on ? "dormant" : undefined}>
      <Relic glyph={profile.value.crest} metal="epic" size={34} />
      <span>
        <b>Level {level}</b>
        <Slits share={into / need} label={`Progress to level ${level + 1}`} />
      </span>
    </a>
  );
}

export function Dock({ here }: { here: Route }) {
  const open = openRoutes.value;
  const left: Route[] = ["", "log"];
  const right: Route = open.includes("achievements") ? "achievements" : "stats";
  const rest = open.filter((name) => !left.includes(name) && name !== right);
  const link = (name: Route) => (
    <li key={name}>
      <a href={href(name)} aria-current={name === here ? "page" : undefined}>
        <Icon name={PAGES[name].icon} size={24} />
        <span>{PAGES[name].short}</span>
      </a>
    </li>
  );
  return (
    <nav class="dock" aria-label="Main">
      <ul>
        {left.map(link)}
        <li class="dock-log">
          <button type="button" onClick={() => void logWorkout()} aria-label="Log workout">
            <svg viewBox="0 0 62 67" aria-hidden="true">
              <path d={ARCH} />
            </svg>
            <Icon name="plus" size={28} />
          </button>
        </li>
        {link(right)}
        <li>
          <button type="button" aria-current={rest.includes(here) ? "page" : undefined} onClick={() => openSheet(() => <More routes={rest} here={here} />, { label: "More pages" })}>
            <Icon name="more" size={24} />
            <span>More</span>
          </button>
        </li>
      </ul>
    </nav>
  );
}

function More({ routes, here }: { routes: Route[]; here: Route }) {
  const { close } = useSheet();
  return (
    <SheetFrame title="More">
      <ul class="more">
        {routes.map((name) => (
          <li key={name}>
            <a href={href(name)} aria-current={name === here ? "page" : undefined} onClick={close}>
              <Icon name={PAGES[name].icon} size={26} />
              {PAGES[name].name}
            </a>
          </li>
        ))}
      </ul>
    </SheetFrame>
  );
}

export function SampleBanner() {
  if (!inSample) return null;
  return (
    <div class="sample">
      <p>
        Sample data. <span>Change anything you like, it never touches your own records.</span>
      </p>
      <button type="button" class="btn btn-stone btn-small" onClick={leaveSample}>
        Leave sample
      </button>
    </div>
  );
}

const typing = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

export function useShortcuts(): void {
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "n" || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return;
      if (typing(event.target) || anySheetOpen()) return;
      event.preventDefault();
      void logWorkout();
    };
    addEventListener("keydown", press);
    return () => removeEventListener("keydown", press);
  }, []);
}
