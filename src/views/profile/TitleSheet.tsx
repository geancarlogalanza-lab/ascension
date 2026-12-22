import { showRelic } from "@/app/open.ts";
import { derived, profile, settings } from "@/data/store.ts";
import type { Title } from "@/domain/titles.ts";
import { describeAmount, integer } from "@/domain/words.ts";
import { xpAtLevel } from "@/domain/xp.ts";
import { Arch } from "@/ui/Arch.tsx";
import { Slits } from "@/ui/parts.tsx";
import { Relic } from "@/ui/Relic.tsx";
import { openSheet, SheetFrame, useSheet } from "@/ui/sheet.tsx";
import "./profile.css";

export function openTitle(title: Title): void {
  openSheet(() => <TitleSheet title={title} />, { label: `Title, ${title.text}` });
}

/** A title you do not have yet, the way it would look, and what is left until it is yours. */
function TitleSheet({ title }: { title: Title }) {
  const { close } = useSheet();
  const { name, crest } = profile.value;
  const { rank, achievement } = title;
  const { total } = derived.value.progress;
  const goal = achievement && derived.value.achievement(achievement);
  const needed = rank ? xpAtLevel(rank.level, settings.value.levels) : 0;
  const share = rank ? Math.min(1, total / needed) : (goal?.share ?? 0);
  return (
    <SheetFrame
      title="Preview"
      foot={
        <>
          {achievement && (
            <button
              type="button"
              class="btn btn-stone"
              onClick={() => {
                close();
                void showRelic(achievement.id);
              }}
            >
              Open achievement
            </button>
          )}
          <button type="button" class={`btn ${achievement ? "btn-bare" : "btn-stone"}`} onClick={close}>
            Close
          </button>
        </>
      }
    >
      <div class="title-preview">
        <Arch state="crest">
          <Relic glyph={crest} metal="epic" />
        </Arch>
        <p>
          <span class="display">{name || "Player"}</span>
          <span class="display herald-title">{title.text}</span>
        </p>
      </div>
      <div class="title-need">
        <p>{title.requirement}</p>
        {(rank || achievement?.measure) && (
          <>
            <Slits share={share} label={`Progress to ${title.text}`} />
            <p class="small quiet numbers">{rank ? `${integer(total)} of ${integer(needed)} XP` : describeAmount(achievement!.measure!, goal!.amount, settings.value)}</p>
          </>
        )}
      </div>
    </SheetFrame>
  );
}
