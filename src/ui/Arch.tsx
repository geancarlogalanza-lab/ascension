import type { ComponentChildren } from "preact";

/** The pointed window. It holds one thing: a day, a crest, a rank. */
export function Arch({ state, children, class: extra = "" }: { state?: string; children?: ComponentChildren; class?: string }) {
  return (
    <span class={`arch ${extra}`} data-state={state}>
      <svg viewBox="0 0 100 128" preserveAspectRatio="none" aria-hidden="true">
        <path d="M1 127V50Q1 20 50 1 99 20 99 50V127Z" vector-effect="non-scaling-stroke" />
      </svg>
      <span>{children}</span>
    </span>
  );
}
