import type { ComponentChildren } from "preact";

export type FigureItem = { label: string; value: string; small?: string; to?: string };

/** A few numbers in a row. Each one leads to where it comes from, when there is such a place. */
export function Figures({ items }: { items: (FigureItem | false | null | undefined)[] }) {
  return (
    <ul class="figures">
      {items.map((item) => {
        if (!item) return null;
        const inside: ComponentChildren = (
          <>
            <span class="display numbers">
              {item.value}
              {item.small && <small> {item.small}</small>}
            </span>
            <span>{item.label}</span>
          </>
        );
        return <li key={item.label}>{item.to ? <a href={item.to}>{inside}</a> : <div>{inside}</div>}</li>;
      })}
    </ul>
  );
}
