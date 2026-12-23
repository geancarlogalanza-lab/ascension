import { useEffect, useState } from "preact/hooks";
import { canSend, lastBackup, saveBackup, saveSpreadsheet, sendBackup } from "@/app/files.ts";
import { forget } from "@/app/keep.ts";
import { enterSample, inSample, leaveSample } from "@/app/sample.ts";
import { resetRules, resettingRules, saveSettings } from "@/data/actions.ts";
import { preview, replaceAll, settings, sources } from "@/data/store.ts";
import { consequences } from "@/ui/consequences.tsx";
import { Icon } from "@/ui/Icon.tsx";
import { TextField } from "@/ui/parts.tsx";
import { confirm, openSheet, SheetFrame, useSheet } from "@/ui/sheet.tsx";
import { failed, toast } from "@/ui/toast.tsx";
import { Group, Section } from "./controls.tsx";
import { backupDate, contents, RestoreButton } from "./restore.tsx";

export function Data() {
  const now = sources.value;
  const { timeZone } = settings.value;
  const [last, setLast] = useState(lastBackup);
  const [sends] = useState(canSend);

  if (inSample) {
    return (
      <Section title="Your data" note="You are looking at sample data. Backups and resets work on your own records, so leave the sample first.">
        <button type="button" class="btn btn-stone" onClick={leaveSample}>
          Leave sample
        </button>
      </Section>
    );
  }
  return (
    <Section title="Your data" note={`This device holds ${contents(now)}.`}>
      <Storage />
      <Group title="Backup" note={`One file with everything in it, settings included. ${last ? `The last one was saved on ${backupDate(last, timeZone)}.` : "You have not saved one yet."}`}>
        <div class="choices">
          <button
            type="button"
            class="btn btn-stone"
            onClick={() => {
              saveBackup();
              setLast(lastBackup());
              toast("Backup saved to your downloads.");
            }}
          >
            <Icon name="download" />
            Save a backup
          </button>
          {sends && (
            <button type="button" class="btn btn-stone" onClick={() => void sendBackup().then((sent) => sent && setLast(lastBackup()), failed)}>
              <Icon name="upload" />
              Send to another app
            </button>
          )}
        </div>
      </Group>
      <Group title="Restore" note="Bring back a backup, or move here from another device. You see what is in it before anything changes.">
        <RestoreButton class="btn btn-stone">
          <Icon name="undo" />
          Choose a backup
        </RestoreButton>
      </Group>
      {now.workouts.length > 0 && (
        <Group title="Spreadsheet" note="Every set you logged, one per row, for Excel or Google Sheets. It cannot be restored, so keep a backup too.">
          <button type="button" class="btn btn-stone" onClick={saveSpreadsheet}>
            <Icon name="table" />
            Save as CSV
          </button>
        </Group>
      )}
      <Group title="Sample data" note="Look around in a journey that is already seven months old. It is kept apart from yours, and gone when you leave it.">
        <button type="button" class="btn btn-stone" onClick={enterSample}>
          Open the sample
        </button>
      </Group>
      <Group title="Original rules" note="Sets XP values, levels, ranks, streaks and the inactivity penalty back to how they were on the first day. Your records stay.">
        <button type="button" class="btn btn-stone" onClick={() => void askForRules()}>
          Go back to the original rules
        </button>
      </Group>
      <Group title="Start over" note="Deletes every workout, goal, achievement and setting on this device.">
        <button type="button" class="btn btn-stone btn-harm" onClick={() => openSheet(() => <Reset />, { label: "Delete everything" })}>
          <Icon name="trash" />
          Delete everything
        </button>
      </Group>
    </Section>
  );
}

/** Browsers may clear a site's storage when space runs out, unless they agreed not to. */
function Storage() {
  const [safe, setSafe] = useState<boolean | null>(null);
  useEffect(() => {
    navigator.storage?.persisted?.().then(setSafe, () => {});
  }, []);
  const ask = () =>
    navigator.storage.persist().then((agreed) => {
      setSafe(agreed);
      toast(agreed ? "This browser will keep your records." : "The browser did not agree. Install the app or save a backup now and then.", { seconds: 7 });
    }, failed);
  return (
    <Group
      title="Where it is"
      note={`In this browser, on this device, and nowhere else.${safe === true ? " The browser has agreed to keep it, even when space runs low." : safe === false ? " The browser could clear it if the device runs out of space." : ""}`}
    >
      {safe === false && (
        <button type="button" class="btn btn-stone" onClick={() => void ask()}>
          <Icon name="lock" />
          Ask the browser to keep it
        </button>
      )}
    </Group>
  );
}

async function askForRules(): Promise<void> {
  const before = settings.peek();
  const lines = consequences(preview(resettingRules));
  const sure = await confirm({
    title: "Go back to the original rules?",
    body: (
      <>
        <p>Your own XP values, levels, ranks and streak rules are replaced. The inactivity penalty is judged by its original rule from today on.</p>
        {lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </>
    ),
    confirm: "Use the original rules",
  });
  if (!sure) return;
  const { xp, levels, ranks, streak, inactivity } = before;
  await resetRules().then(() => toast("The original rules are back.", { seconds: 12, action: { label: "Undo", run: () => void saveSettings({ xp, levels, ranks, streak, inactivity }).catch(failed) } }), failed);
}

const WORD = "delete";

function Reset() {
  const { close } = useSheet();
  const [typed, setTyped] = useState("");
  const [saved, setSaved] = useState(false);
  const sure = typed.trim().toLowerCase() === WORD;
  const reset = () =>
    replaceAll(null).then(() => {
      forget("draft", "notices", "backup", "avatar");
      close();
      location.hash = "";
    }, failed);
  return (
    <SheetFrame
      title="Delete everything?"
      foot={
        <>
          <button type="button" class="btn btn-stone btn-harm" disabled={!sure} onClick={() => void reset()}>
            Delete everything
          </button>
          <button type="button" class="btn btn-bare" onClick={close}>
            Keep it
          </button>
        </>
      }
    >
      <form
        class="stack"
        onSubmit={(event) => {
          event.preventDefault();
          if (sure) void reset();
        }}
      >
        <p>This device holds {contents(sources.value)}. All of it goes, together with your profile and settings, and there is no way to bring it back without a backup.</p>
        <button
          type="button"
          class="btn btn-stone"
          onClick={() => {
            saveBackup();
            setSaved(true);
          }}
        >
          <Icon name={saved ? "check" : "download"} />
          {saved ? "Backup saved" : "Save a backup first"}
        </button>
        <TextField label={`Type ${WORD} to confirm`} value={typed} onChange={setTyped} max={12} />
      </form>
    </SheetFrame>
  );
}
