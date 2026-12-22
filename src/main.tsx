import { render } from "preact";
import { App } from "@/app/App.tsx";
import { applyLook } from "@/app/look.ts";
import { watchInactivity } from "@/app/notices.ts";
import { logWorkout } from "@/app/open.ts";
import { databaseName, inSample } from "@/app/sample.ts";
import { keepOffline } from "@/app/update.ts";
import { nowInstant, setClock, watchDate } from "@/data/clock.ts";
import { openStore, phase, refreshToday, replaceAll, sources } from "@/data/store.ts";
import "@/styles/base.css";
import "@/styles/parts.css";
import "@/styles/shared.css";
import "@/styles/shell.css";

async function start(): Promise<void> {
  const asked = new URLSearchParams(location.search);
  // While developing, ?now=2026-12-24T23:59:50%2B08:00 starts the clock there, to test midnight.
  const now = import.meta.env.DEV && asked.get("now");
  if (now) setClock(Date.parse(now));
  applyLook();
  render(<App />, document.getElementById("app")!);
  await openStore(databaseName);
  if (inSample && phase.peek() === "new") {
    const { sampleSources } = await import("@/data/sample.ts");
    await replaceAll(sampleSources(nowInstant()));
  }
  watchDate(() => sources.peek().settings.timeZone, refreshToday);
  watchInactivity();

  // The shortcut on the icon of the installed app.
  if (asked.get("do") === "log") {
    history.replaceState(null, "", location.pathname + location.hash);
    if (phase.peek() === "ready") void logWorkout();
  }
  keepOffline().catch(console.error);
}

void start();
