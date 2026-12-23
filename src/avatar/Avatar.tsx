import { signal } from "@preact/signals";
import { useLayoutEffect, useRef } from "preact/hooks";
import { mood } from "@/app/climb.ts";
import { STAGES, type Appearance } from "@/domain/avatar.ts";
import type { Slot } from "./engine.ts";
import { shownIn, worn } from "./state.ts";
import "./avatar.css";

type Engine = typeof import("./engine.ts");

/** The part that draws. It arrives after the page, and the place for the avatar is kept free until then. */
export const engine = signal<Engine | null>(null);
let asked = false;
export function loadEngine(): void {
  if (asked) return;
  asked = true;
  import("./engine.ts").then(
    (part) => (engine.value = part),
    (error: unknown) => {
      asked = false;
      console.error(error);
    },
  );
}

/** Units of the figure, which is 200 tall. The feet stand on the lower edge minus what is below. */
const MODES = {
  hero: { place: "main", layer: 0, view: { tall: 235, below: 22, across: 0.5, flip: true } },
  portrait: { place: "main", layer: 0, view: { tall: 252, below: 22, across: 0.5, flip: false } },
  companion: { place: "page", layer: 0, view: { tall: 240, below: 16, across: 0.42, flip: true } },
  small: { place: "page", layer: 0, view: { tall: 240, below: 16, across: 0.42, flip: true } },
  rite: { place: "main", layer: 1, view: { tall: 262, below: 24, across: 0.5, flip: false } },
} satisfies Record<string, { place: "main" | "page" } & Omit<Slot, "element">>;

type Props = {
  mode: keyof typeof MODES;
  /** On the reward screen: the look of the level that was just reached. */
  ascendTo?: Appearance;
};

/** A place for the avatar to stand. There can be many of these, but only ever one avatar. */
export function Avatar({ mode, ascendTo }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const { place, layer, view } = MODES[mode];
  const shown = shownIn(place);
  const part = engine.value;
  useLayoutEffect(() => {
    if (shown) loadEngine();
  }, [shown]);
  useLayoutEffect(() => {
    if (!shown || !part) return;
    const leave = part.mount({ element: host.current!, layer, view });
    if (ascendTo) part.ascend(ascendTo);
    return () => {
      leave();
      if (ascendTo) part.restore();
    };
  }, [shown, part]);
  if (!shown) return null;
  return (
    <div class={`avatar avatar-${mode}`} data-mood={mood.value} ref={host}>
      {layer === 0 && (
        <button
          type="button"
          class="avatar-touch"
          aria-label={`Your avatar, ${STAGES[worn.value.worn.stage]!.name}. Press to see a move.`}
          onClick={() => part?.perform()}
          onPointerEnter={(event) => event.pointerType === "mouse" && part?.notice()}
        />
      )}
    </div>
  );
}
