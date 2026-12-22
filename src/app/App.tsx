import { signal } from "@preact/signals";
import type { ComponentType } from "preact";
import { useEffect, useRef } from "preact/hooks";
import { phase } from "@/data/store.ts";
import { Guard } from "@/ui/Guard.tsx";
import { SheetHost } from "@/ui/sheet.tsx";
import { ToastHost } from "@/ui/toast.tsx";
import { preloadSheets } from "./open.ts";
import { openRoutes, PAGES, route, type Route } from "./router.ts";
import { Dock, SampleBanner, Side, useShortcuts } from "./Shell.tsx";

/** Pages that have arrived. "failed" is one that could not be fetched. */
const pages = signal<Partial<Record<Route, ComponentType | "failed">>>({});

const fetchPage = (name: Route): Promise<void> => {
  if (typeof pages.peek()[name] === "function") return Promise.resolve();
  return PAGES[name].load().then(
    (part) => void (pages.value = { ...pages.peek(), [name]: part.default }),
    (error: unknown) => {
      console.error(error);
      pages.value = { ...pages.peek(), [name]: "failed" };
    },
  );
};

const whenIdle = (work: () => void) => ("requestIdleCallback" in window ? requestIdleCallback(work, { timeout: 3000 }) : setTimeout(work, 1200));

const welcome = signal<ComponentType | null>(null);
const rewards = signal<ComponentType | null>(null);

export function App() {
  const Rewards = rewards.value;
  return (
    <>
      <Phase />
      <SheetHost />
      {Rewards && <Rewards />}
      <ToastHost />
    </>
  );
}

function Phase() {
  const now = phase.value;
  useEffect(() => {
    if (now === "new") void import("@/views/welcome/Welcome.tsx").then((part) => (welcome.value = () => <part.default />));
  }, [now]);
  if (now === "ready") return <Ready />;
  if (now === "failed") return <Failed />;
  const Welcome = welcome.value;
  return now === "new" && Welcome ? <Welcome /> : <div class="opening" role="status" aria-label="Opening your records" />;
}

function Ready() {
  const here = openRoutes.value.includes(route.value) ? route.value : "";
  const page = pages.value[here];
  const main = useRef<HTMLElement>(null);
  const seen = useRef(here);
  useShortcuts();

  useEffect(() => {
    void fetchPage(here);
    document.title = here ? `${PAGES[here].name} | Ascension` : "Ascension";
  }, [here]);
  useEffect(() => {
    // A new page starts at its top, and a screen reader starts at its heading.
    if (seen.current === here || typeof page !== "function") return;
    seen.current = here;
    scrollTo({ top: 0, behavior: "instant" });
    main.current?.focus({ preventScroll: true });
  }, [here, page]);
  useEffect(() => {
    whenIdle(async () => {
      const part = await import("@/rewards/Rewards.tsx").catch(console.error);
      if (part) rewards.value = part.default;
      for (const name of Object.keys(PAGES) as Route[]) await fetchPage(name);
      await preloadSheets();
    });
  }, []);

  const View = typeof page === "function" ? page : null;
  return (
    <div class="app">
      <button type="button" class="skip btn btn-lit" onClick={() => main.current?.focus()}>
        Skip to content
      </button>
      <Side here={here} />
      <main ref={main} tabIndex={-1}>
        <SampleBanner />
        {View && (
          <Guard key={here} fallback={<Fault title="This page ran into a problem" text="Your records are safe on this device. Reload the app and try again." />}>
            <View />
          </Guard>
        )}
        {page === "failed" && <Fault title="This page did not load" text="Your records are safe on this device. Check your connection, then try again." />}
      </main>
      <Dock here={here} />
    </div>
  );
}

const Fault = ({ title, text }: { title: string; text: string }) => (
  <div class="page">
    <div class="empty">
      <h1 class="display">{title}</h1>
      <p>{text}</p>
      <button type="button" class="btn btn-lit" onClick={() => location.reload()}>
        Reload
      </button>
    </div>
  </div>
);

function Failed() {
  return (
    <main class="page failed">
      <h1 class="display">Your records could not be opened</h1>
      <p>
        The browser did not let Ascension reach its storage. This happens in some private windows, when storage is full, or when site data is blocked. Nothing was deleted.
      </p>
      <button type="button" class="btn btn-lit" onClick={() => location.reload()}>
        Try again
      </button>
    </main>
  );
}
