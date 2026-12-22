import { deleteAchievement, lockAchievement, restoreAchievement, saveProfile, unlockAchievement } from "@/data/actions.ts";
import { achievements, derived, exercises, preview, profile, settings, sources } from "@/data/store.ts";
import { isBuiltIn } from "@/domain/achievements.ts";
import { formatDate } from "@/domain/time.ts";
import type { Achievement, Id } from "@/domain/types.ts";
import { describeAmount, describeMeasure } from "@/domain/words.ts";
import { valuesAt } from "@/domain/xp.ts";
import { nowInstant } from "@/data/clock.ts";
import { consequences } from "@/ui/consequences.tsx";
import { Icon } from "@/ui/Icon.tsx";
import { RARITY_NAMES, shade } from "@/ui/metal.ts";
import { Niche } from "@/ui/Niche.tsx";
import { Slits, Xp } from "@/ui/parts.tsx";
import { confirm, openSheet, SheetFrame, useSheet } from "@/ui/sheet.tsx";
import { failed, toast } from "@/ui/toast.tsx";
import { openAchievementEditor } from "./AchievementEditor.tsx";
import "./achievements.css";

export function openRelic(id: Id): void {
  openSheet(() => <RelicSheet id={id} />, { label: "Achievement" });
}

function RelicSheet({ id }: { id: Id }) {
  const sheet = useSheet();
  const achievement = achievements.value.find((one) => one.id === id);
  if (!achievement) {
    return (
      <SheetFrame title="Achievement">
        <p class="quiet">This achievement was deleted.</p>
      </SheetFrame>
    );
  }
  const unlock = sources.value.unlocks.find((one) => one.id === id);
  const state = derived.value.achievement(achievement);
  const { xp } = settings.value;
  const earned = unlock && derived.value.progress.entries.find((entry) => entry.key === `achievement:${id}`);
  const worth = earned ? earned.amount : valuesAt(xp.rules, nowInstant()).rarity[achievement.rarity];
  const titleId = `achievement:${id}`;
  const worn = profile.value.titleId === titleId;

  return (
    <SheetFrame
      title={achievement.name}
      foot={
        <>
          {!unlock && (
            <button type="button" class="btn btn-stone" onClick={() => void unlockNow(achievement, state?.amount ?? 0, sheet.close)}>
              Unlock it myself
            </button>
          )}
          {!isBuiltIn(id) && (
            <button
              type="button"
              class="btn btn-stone"
              onClick={() => {
                sheet.close();
                openAchievementEditor(achievement);
              }}
            >
              <Icon name="edit" size={20} />
              Edit
            </button>
          )}
          {unlock && !state?.reached && (
            <button type="button" class="btn btn-bare" onClick={() => void lockAgain(achievement)}>
              <Icon name="lock" size={20} />
              Lock again
            </button>
          )}
          {!isBuiltIn(id) && (
            <button type="button" class="btn btn-bare btn-harm foot-end" onClick={() => void remove(achievement).then((gone) => gone && sheet.close())}>
              <Icon name="trash" size={20} />
              Delete
            </button>
          )}
        </>
      }
    >
      <div class="relic-sheet">
        <Niche glyph={achievement.glyph} rarity={achievement.rarity} unlocked={Boolean(unlock)} />
        <div>
          <p class="relic-rarity" style={{ color: shade(achievement.rarity, 0.72) }}>
            {RARITY_NAMES[achievement.rarity]}
          </p>
          {achievement.description && <p class="relic-words">{achievement.description}</p>}
          <p class="quiet">{achievement.measure ? `${describeMeasure(achievement.measure, exercises.value, settings.value)}.` : "You unlock it yourself."}</p>
          {unlock ? (
            <p>
              Unlocked {formatDate(unlock.day)}
              {unlock.by === "player" && achievement.measure ? ", by you" : ""}
            </p>
          ) : (
            state && (
              <div class="relic-progress">
                <Slits share={state.share} label="Progress" />
                <p class="small numbers">{describeAmount(achievement.measure!, state.amount, settings.value)}</p>
              </div>
            )
          )}
          {xp.on && (
            <p>
              <Xp amount={worth} held={earned?.held} />
            </p>
          )}
        </div>
      </div>
      {achievement.title && (
        <div class="relic-title">
          <p>
            Title <span class="display">{achievement.title}</span>
          </p>
          {unlock ? (
            <button type="button" class="btn btn-stone btn-small" disabled={worn} onClick={() => void saveProfile({ titleId }).then(() => toast(`You are now ${achievement.title}.`, { about: "title" }), failed)}>
              {worn ? "You wear it" : "Wear it"}
            </button>
          ) : (
            <span class="tag">
              <Icon name="lock" size={17} />
              Comes with it
            </span>
          )}
        </div>
      )}
    </SheetFrame>
  );
}

async function unlockNow(achievement: Achievement, amount: number, close: () => void): Promise<void> {
  if (achievement.measure) {
    const sure = await confirm({
      title: `Unlock ${achievement.name}?`,
      body: <p>You are at {describeAmount(achievement.measure, amount, settings.value)}. It is your collection, so you can still unlock it now.</p>,
      confirm: "Unlock it",
    });
    if (!sure) return;
  }
  close();
  unlockAchievement(achievement.id).catch(failed);
}

async function lockAgain(achievement: Achievement): Promise<void> {
  const lines = consequences(preview((current) => ({ ...current, unlocks: current.unlocks.filter((one) => one.id !== achievement.id) })));
  const sure = await confirm({
    title: `Lock ${achievement.name} again?`,
    body: (
      <>
        <p>It goes back to being locked. You can unlock it again at any time.</p>
        {lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </>
    ),
    confirm: "Lock it",
    cancel: "Keep it unlocked",
    harm: true,
  });
  if (sure) lockAchievement(achievement.id).catch(failed);
}

async function remove(achievement: Achievement): Promise<boolean> {
  const { id } = achievement;
  const lines = consequences(
    preview((current) => ({ ...current, achievements: current.achievements.filter((one) => one.id !== id), unlocks: current.unlocks.filter((one) => one.id !== id) })),
  );
  const sure = await confirm({
    title: `Delete ${achievement.name}?`,
    body: (
      <>
        <p>It disappears from your collection.</p>
        {lines.map((line) => (
          <p key={line}>{line}</p>
        ))}
      </>
    ),
    confirm: "Delete achievement",
    cancel: "Keep it",
    harm: true,
  });
  if (!sure) return false;
  const unlock = sources.peek().unlocks.find((one) => one.id === id);
  try {
    await deleteAchievement(id);
    toast("Achievement deleted.", { action: { label: "Undo", run: () => void restoreAchievement(achievement, unlock).catch(failed) } });
    return true;
  } catch (error) {
    failed(error);
    return false;
  }
}
