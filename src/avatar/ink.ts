import { blend, css, readColor, type Rgb } from "./math.ts";

/** The colors of the figure, all taken from the theme: stone for cloth, bone for wraps, light for the rest. */
export type Ink = Record<
  "coat" | "coatEdge" | "coatDeep" | "fold" | "legs" | "legsEdge" | "legsDeep" | "under" | "wrap" | "wrapEdge" | "wrapDeep" | "scarf" | "scarfEdge" | "scarfDeep" | "metal" | "metalEdge" | "void",
  string
> & { light: [Rgb, Rgb, Rgb]; moon: Rgb; ground: Rgb };

const TOKENS = ["--ground", "--stone-2", "--stone-3", "--iron", "--bone", "--ash", "--lit-1", "--lit-2", "--lit-3"] as const;

export function readInk(element: Element): { ink: Ink; key: string } {
  const style = getComputedStyle(element);
  const values = TOKENS.map((token) => style.getPropertyValue(token).trim());
  return { ink: mixInk(values.map(readColor)), key: values.join() };
}

export function mixInk([ground, stone2, stone3, iron, bone, ash, lit1, lit2, lit3]: Rgb[]): Ink {
  const [g, s2, s3, i, b, a, l1, l2, l3] = [ground!, stone2!, stone3!, iron!, bone!, ash!, lit1!, lit2!, lit3!];
  return {
    coat: css(blend(s3, i, 0.1)),
    coatEdge: css(blend(s3, i, 0.75)),
    coatDeep: css(blend(s2, g, 0.45)),
    fold: css(blend(s2, g, 0.25)),
    legs: css(blend(s2, g, 0.1)),
    legsEdge: css(blend(s3, i, 0.4)),
    legsDeep: css(blend(s2, g, 0.6)),
    under: css(blend(s2, g, 0.5)),
    wrap: css(blend(a, g, 0.34)),
    wrapEdge: css(blend(b, a, 0.4)),
    wrapDeep: css(blend(a, g, 0.68)),
    scarf: css(blend(l3, g, 0.38)),
    scarfEdge: css(blend(l2, l3, 0.45)),
    scarfDeep: css(blend(l3, g, 0.7)),
    metal: css(blend(i, s3, 0.45)),
    metalEdge: css(blend(i, b, 0.3)),
    void: css(blend(g, [0, 0, 0], 0.5)),
    light: [l1, l2, l3],
    moon: blend(i, b, 0.55),
    ground: g,
  };
}
