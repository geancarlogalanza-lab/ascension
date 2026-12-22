import { toast } from "@/ui/toast.tsx";

const HOUR = 3_600_000;

/** Makes the app work offline, and says so when a newer version is ready. */
export async function keepOffline(): Promise<void> {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  const { serviceWorker } = navigator;
  const registration = await serviceWorker.register("./sw.js");

  let agreed = false;
  serviceWorker.addEventListener("controllerchange", () => agreed && location.reload());
  const offer = (worker: ServiceWorker) =>
    toast("A new version of Ascension is ready.", {
      seconds: 30,
      action: {
        label: "Update",
        run: () => {
          agreed = true;
          worker.postMessage("update");
        },
      },
    });

  // Without a controller this is the first visit, and there is nothing to update from.
  const wait = (worker: ServiceWorker | null) =>
    worker?.addEventListener("statechange", () => {
      if (worker.state === "installed" && serviceWorker.controller) offer(worker);
    });
  if (registration.waiting && serviceWorker.controller) offer(registration.waiting);
  wait(registration.installing);
  registration.addEventListener("updatefound", () => wait(registration.installing));

  // An installed app can stay open for days, so it looks again when it comes back into view.
  let checked = Date.now();
  document.addEventListener("visibilitychange", () => {
    if (document.hidden || Date.now() - checked < HOUR) return;
    checked = Date.now();
    registration.update().catch(() => {});
  });
}
