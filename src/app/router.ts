import { computed, signal } from "@preact/signals";
import type { ComponentType } from "preact";
import { settings } from "@/data/store.ts";
import type { IconName } from "@/ui/Icon.tsx";

export const ROUTES = ["", "log", "achievements", "milestones", "challenges", "stats", "profile", "settings"] as const;
export type Route = (typeof ROUTES)[number];

type Page = { name: string; short: string; icon: IconName; load: () => Promise<{ default: ComponentType }> };

export const PAGES: Record<Route, Page> = {
  "": { name: "Dashboard", short: "Dashboard", icon: "spire", load: () => import("@/views/dashboard/Dashboard.tsx") },
  log: { name: "Workout log", short: "Log", icon: "log", load: () => import("@/views/log/Log.tsx") },
  achievements: { name: "Achievements", short: "Achievements", icon: "relic", load: () => import("@/views/achievements/Achievements.tsx") },
  milestones: { name: "Milestones", short: "Milestones", icon: "peak", load: () => import("@/views/milestones/Milestones.tsx") },
  challenges: { name: "Challenges", short: "Challenges", icon: "blades", load: () => import("@/views/challenges/Challenges.tsx") },
  stats: { name: "Statistics", short: "Statistics", icon: "slits", load: () => import("@/views/stats/Stats.tsx") },
  profile: { name: "Player profile", short: "Profile", icon: "helm", load: () => import("@/views/profile/Profile.tsx") },
  settings: { name: "Settings", short: "Settings", icon: "levers", load: () => import("@/views/settings/Settings.tsx") },
};

const read = (): { route: Route; rest: string } => {
  const [first = "", ...rest] = location.hash.replace(/^#\/?/, "").split("/");
  return { route: (ROUTES as readonly string[]).includes(first) ? (first as Route) : "", rest: decodeURIComponent(rest.join("/")) };
};

const place = signal(read());
addEventListener("hashchange", () => (place.value = read()));

export const route = computed(() => place.value.route);
/** What follows the page in the address, such as the exercise on the statistics page. */
export const detail = computed(() => place.value.rest);
export const href = (to: Route, rest = ""): string => `#/${to}${rest ? `/${encodeURIComponent(rest)}` : ""}`;
export const go = (to: Route, rest = ""): void => {
  location.hash = href(to, rest);
};

/** Pages of a mechanic that is switched off disappear from the menu. Their records stay. */
export const openRoutes = computed<Route[]>(() => {
  const { achievements, milestones, challenges } = settings.value;
  return ROUTES.filter((one) => (one !== "achievements" || achievements.on) && (one !== "milestones" || milestones.on) && (one !== "challenges" || challenges.on));
});
