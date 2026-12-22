import type { Achievement, AchievementGroup, Measure, Rarity } from "./types";

const make = (
  group: AchievementGroup,
  id: string,
  name: string,
  description: string,
  rarity: Rarity,
  glyph: string,
  measure: Measure,
  title = "",
): Achievement => ({ id: `a:${id}`, group, name, description, rarity, glyph, measure, title, createdAt: "", updatedAt: "" });

const count = (metric: Measure["metric"], target: number, weeks?: number): Measure => (weeks ? { metric, target, weeks } : { metric, target });

/** The collection every player starts with. Players add their own next to it. */
export const BUILT_IN: Achievement[] = [
  make("workouts", "first-light", "First Light", "The first window is lit.", "common", "torch", count("workouts", 1)),
  make("workouts", "rhythm", "Finding a Rhythm", "It is starting to feel like yours.", "common", "barbell", count("workouts", 10)),
  make("workouts", "set-in-iron", "Set in Iron", "What you repeat becomes solid.", "uncommon", "anvil", count("workouts", 25)),
  make("workouts", "half-hundred", "Half a Hundred", "Fifty times you showed up.", "rare", "plate", count("workouts", 50)),
  make("workouts", "centurion", "Centurion", "A hundred sessions stand behind you.", "epic", "laurel", count("workouts", 100), "the Centurion"),
  make("workouts", "long-climb", "The Long Climb", "Few get to see this view.", "legendary", "spire", count("workouts", 250), "the Tireless"),
  make("workouts", "five-hundred", "Five Hundred Fires", "There is light on every floor.", "legendary", "sun", count("workouts", 500), "the Everburning"),

  make("consistency", "kindling", "Kindling", "A small fire, kept alive.", "common", "flame", count("streak", 5, 2)),
  make("consistency", "unbroken", "Unbroken", "Link after link, the chain holds.", "uncommon", "chain", count("streak", 15, 6), "the Unbroken"),
  make("consistency", "steady-flame", "Steady Flame", "It no longer depends on the weather.", "rare", "hourglass", count("streak", 40, 13)),
  make("consistency", "eternal-flame", "Eternal Flame", "Some fires do not go out.", "epic", "brazier", count("streak", 100, 26), "the Eternal"),
  make("consistency", "past-my-best", "Past My Best", "The one you beat was yourself.", "rare", "wings", count("streak-records", 1)),
  make("consistency", "oathkeeper", "Oathkeeper", "You gave yourself your word, and kept it.", "rare", "shield", count("consistency-challenges", 1), "the Oathkeeper"),
  make("consistency", "wise-rest", "Wise Rest", "Strength is built while you rest.", "common", "moon", count("recovery", 1)),
  make("consistency", "rekindled", "Rekindled", "Coming back is its own kind of strength.", "uncommon", "phoenix", count("returns", 1), "the Returned"),

  make("growth", "breakthrough", "Breakthrough", "A wall stood here yesterday.", "uncommon", "hammer", count("records", 1)),
  make("growth", "ten-walls", "Ten Walls Down", "None of them grew back.", "rare", "sword", count("records", 10)),
  make("growth", "beyond-measure", "Beyond Measure", "Fifty times further than before.", "epic", "crown", count("records", 50), "the Relentless"),
  make("growth", "new-technique", "New Technique", "The first try is the heaviest.", "common", "scroll", count("learned", 1)),
  make("growth", "wide-arsenal", "Wide Arsenal", "A tool for every kind of day.", "rare", "kettlebell", count("learned", 10), "the Versatile"),
  make("growth", "own-terms", "On My Own Terms", "Your rules, your finish line.", "uncommon", "key", count("challenges", 1)),
  make("growth", "trial-master", "Trial Master", "You set the trials and passed them.", "epic", "gate", count("challenges", 5), "the Self-Made"),
  make("growth", "waypoint", "Waypoint", "You said you would get here.", "uncommon", "peak", count("milestones", 1)),
  make("growth", "pathfinder", "Pathfinder", "There was no map, so you drew one.", "rare", "compass", count("milestones", 5), "the Pathfinder"),
];

export const isBuiltIn = (id: string): boolean => id.startsWith("a:");
