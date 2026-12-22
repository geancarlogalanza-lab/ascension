# Ascension

A personal game on top of your own training. You decide what you train, when you train and when you rest. Ascension keeps the record and turns it into levels, ranks, achievements and an avatar that grows with you.

## Start it on this computer

You need Node 24 or newer. Open a terminal in this folder:

```powershell
npm install
```

```powershell
npm run dev
```

Then open http://localhost:5220. The first screen lets you start, look around with sample data, or restore a backup.

The port never changes by itself. If it is taken, the command stops and says so.

## Use it on your phone

1. Open https://ascension-six-taupe.vercel.app
2. Add it to your home screen from the browser menu.
3. Open it from the home screen and start there. On an iPhone, the app on the home screen keeps its own records, separate from Safari.

After the first visit it opens without a connection.

To put a newer version online, run this in this folder:

```powershell
npx vercel --prod
```

The app tells you when a newer version is ready and waits for you to press Update.

It is a plain static site, so any host works: run `npm run build` and upload the `dist` folder.

## Where your records are

In your browser, on your device, and nowhere else. There is no account and nothing is sent anywhere.

* Records belong to one browser and one address. Your phone and your computer keep separate ones, and so do `localhost` and the online address.
* To move them, save a backup in Settings, Your data, and restore it on the other side. A backup can replace what is there or be combined with it.
* Clearing the site data in your browser deletes them. Save a backup now and then.

## The rules, as they start out

Every number here can be changed in Settings.

**XP.** A workout earns 100 XP, once a day. A personal record earns 40 more, once per workout, however heavy it is. Achievements earn 25 to 400, a milestone 150 and a challenge 200. How much or how long you train never changes it.

**Levels.** Level 2 costs 200 XP and every level after that costs 100 more than the one before.

**Ranks.** Novice 1, Initiate 3, Disciple 7, Veteran 13, Elite 21, Ascendant 33, Legend 50.

**Inactivity penalty.** It starts after 3 whole calendar days in a row without a workout, in Philippine time. A day counts once it is over, so after a workout on Monday you see a warning on Thursday, and the penalty starts at midnight. It takes up to 50 XP and dims the light until your next workout. You can switch it off or choose what it does.

* It only takes XP from the progress inside your level, so it never costs you a level.
* It never touches achievements or workouts.
* Recovery days are never counted. You can mark them ahead of time or afterwards, and the penalty is worked out again.
* Changing the rule never judges days that already passed.
* "Why?" shows the exact days behind every penalty.

**Streak.** A chain of training days that survives up to 4 days off in a row, or a number of days a week if you prefer. It has nothing to do with the penalty.

**Records.** The first time you log an exercise is a starting point. After that, more weight, or more reps at the same weight, is a record.

## The avatar

It has no level of its own. Its seven forms follow your ranks, so with other ranks they come at other levels.

| Form | Comes with |
| --- | --- |
| Plain hood | Novice, level 1 |
| Long scarf | Initiate, level 3 |
| Split coat | Disciple, level 7 |
| Mantle | Veteran, level 13 |
| Spiked guard | Elite, level 21 |
| Four tails | Ascendant, level 33 |
| Crown | Legend, level 50 |

Each form adds cloth, armor and something new to the aura. The body stays the same. New moves and stances open along the way.

On the profile you can play every move, wear an earlier form, and choose the stance and the move it answers a tap with. Settings, Avatar sets where it appears and how rich its effects are. "Automatic" lowers them by itself when a device cannot keep up. If your device asks for less motion, it stands still.

## For whoever changes the code

Preact, TypeScript and Vite. No other libraries run in the browser.

```powershell
npm test
```

```powershell
npm run build
```

One rule holds everything together: **only facts are stored.** Workouts, recovery days, goals and settings are saved. XP, levels, streaks, records and penalties never are. They are worked out from the facts every time, by replaying them in order. That is why nothing can be awarded twice, and why editing an old workout puts everything right again.

| Folder | What is in it |
| --- | --- |
| `src/domain` | The rules, as plain functions without any screen. Start with `types.ts` and `derive.ts`. Default values are in `defaults.ts`. |
| `src/data` | Saving to the device, backups, and everything a player can do (`actions.ts`). |
| `src/avatar` | The avatar: forms, moves, aura and the one canvas it is drawn on. |
| `src/rewards` | Level-ups, unlocks, XP and sounds. |
| `src/spire` | The tower. |
| `src/views` | One folder for each page. |
| `src/ui` | Shared parts, such as sheets, charts and icons. |
| `src/app` | Menu, addresses, theme and updates. |
| `tests` | Tests for the rules, saving, rewards, the avatar and speed. |
| `tools` | Makes the app work offline. |

Good to know:

* Every change goes through `commit()` in `src/data/store.ts`. It is written to the device first and shown after.
* While developing, `?now=2026-12-25T23:59:50%2B08:00` in the address sets the clock, for example to watch midnight pass.
* A new avatar move is a list of poses in `src/avatar/moves.ts`. The tests check that it stays in one piece and ends where it began.
