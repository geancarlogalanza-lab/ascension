import { useState } from "preact/hooks";
import { enterSample } from "@/app/sample.ts";
import { nowInstant } from "@/data/clock.ts";
import { refreshToday, replaceAll, today } from "@/data/store.ts";
import { DEFAULT_RANKS, emptySources } from "@/domain/defaults.ts";
import { LIMITS } from "@/domain/validate.ts";
import { Spire } from "@/spire/Spire.tsx";
import { useOnce } from "@/ui/once.ts";
import { SwitchRow, TextField } from "@/ui/parts.tsx";
import { RestoreButton } from "../settings/restore.tsx";
import "./welcome.css";

/** The first screen a new player sees. The spire has no lit window yet. */
export default function Welcome() {
  const [name, setName] = useState("");
  const [streaks, setStreaks] = useState(true);
  const [penalty, setPenalty] = useState(true);
  const [sound, setSound] = useState(false);
  const { busy, once } = useOnce();

  const start = async () => {
    refreshToday();
    const fresh = emptySources(today.peek(), nowInstant());
    const { settings, profile } = fresh;
    await replaceAll({
      ...fresh,
      profile: { ...profile, name: name.trim() },
      settings: {
        ...settings,
        streak: { ...settings.streak, on: streaks },
        inactivity: settings.inactivity.map((rule) => ({ ...rule, on: penalty })),
        sound: { ...settings.sound, on: sound },
      },
    });
    // Asks the browser not to clear the records when the device runs low on space.
    navigator.storage?.persist?.().catch(() => {});
  };

  return (
    <main class="welcome">
      <div class="welcome-scene">
        <Spire level={1} share={0} ranks={DEFAULT_RANKS} above={18} />
      </div>
      <div class="welcome-text">
        <header>
          <h1 class="display">Ascension</h1>
          <p class="welcome-lead">This spire is yours, and it is still dark. Every workout you log lights more of it.</p>
          <p class="quiet">You decide what you train, when you train and when you rest. The app only keeps count.</p>
        </header>
        <form
          onSubmit={(event) => {
            event.preventDefault();
            once(start);
          }}
        >
          <TextField label="Your name" placeholder="Optional" value={name} onChange={setName} max={LIMITS.name} />
          <fieldset class="welcome-parts">
            <legend>
              In play from the start <span class="small quiet">Change it any time in Settings.</span>
            </legend>
            <SwitchRow label="Streaks" note="Count how long you keep going. Days off are fine." checked={streaks} onChange={setStreaks} />
            <SwitchRow label="Inactivity penalty" note="After 3 inactive days in a row it takes 50 XP, never a level. Recovery days do not count." checked={penalty} onChange={setPenalty} />
            <SwitchRow label="Sounds" note="Short bells for XP, levels and achievements." checked={sound} onChange={setSound} />
          </fieldset>
          <div class="welcome-actions">
            <button type="submit" class="btn btn-lit" disabled={busy}>
              Start climbing
            </button>
            <button type="button" class="btn btn-stone" onClick={enterSample}>
              Look around with sample data
            </button>
          </div>
          <p class="quiet">
            Coming from another device? <RestoreButton class="link">Restore a backup</RestoreButton>
          </p>
        </form>
      </div>
    </main>
  );
}
