import { useSignal, type Signal } from "@preact/signals";
import type { ComponentChildren } from "preact";
import { useLayoutEffect, useRef, useState } from "preact/hooks";
import type { Bucket, Point } from "@/domain/stats.ts";
import { ticksBetween } from "@/domain/stats.ts";
import { addMonths, dayFrom, dayNumber, formatMonthShort, formatShort, monthOf } from "@/domain/time.ts";
import type { Day } from "@/domain/types.ts";
import { number } from "@/domain/words.ts";
import { Icon } from "./Icon.tsx";
import "./charts.css";

/* ------------------------------------------------------------------ the frame around a chart */

type Table = { head: string[]; rows: (string | number)[][] };
type LegendItem = { name: string; mark: "trained" | "rested" | "line" | "record" | "estimate" };

/** A title, a legend when there is more than one kind of mark, and the same numbers as a table. */
export function ChartFrame({ title, note, legend, table, children }: { title: string; note?: ComponentChildren; legend?: LegendItem[]; table: Table; children: ComponentChildren }) {
  const [asTable, setAsTable] = useState(false);
  return (
    <section class="chart" aria-label={title}>
      <header>
        <div>
          <h2 class="display">{title}</h2>
          {note && <p class="quiet small">{note}</p>}
        </div>
        <button type="button" class="btn btn-bare btn-small" onClick={() => setAsTable(!asTable)}>
          <Icon name={asTable ? "chart" : "table"} size={19} />
          {asTable ? "Show chart" : "Show table"}
        </button>
      </header>
      {legend && !asTable && (
        <ul class="legend">
          {legend.map(({ name, mark }) => (
            <li key={name}>
              <i data-mark={mark} />
              {name}
            </li>
          ))}
        </ul>
      )}
      {asTable ? <DataTable title={title} {...table} /> : children}
    </section>
  );
}

export function DataTable({ title, head, rows }: Table & { title: string }) {
  return (
    <div class="table-wrap" tabIndex={0} role="region" aria-label={`${title}, as a table`}>
      <table class="data">
        <thead>
          <tr>
            {head.map((name) => (
              <th key={name} scope="col">
                {name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i}>
              {row.map((value, j) => (
                <td key={j}>{value}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ------------------------------------------------------------------ the plot: size, pointer, keys, tooltip */

const FOOT = 26;
const HEAD = 22;

type Drawing = {
  marks: ComponentChildren;
  /** Center of each position, and the top of what is drawn there. */
  xAt: (i: number) => number;
  topAt: (i: number) => number;
  /** What is drawn over the position being read. */
  lift: (i: number) => ComponentChildren;
  labels: { x: number; text: string }[];
};

type PlotProps = {
  label: string;
  count: number;
  /** The narrowest a position may get. Below that the plot scrolls, starting at the newest end. */
  least: number;
  height: number;
  ticks: { y: number; text: string }[];
  axis: number;
  draw: (width: number) => Drawing;
  tip: (i: number) => ComponentChildren;
};

/** Labels from the right, because the newest matter most, dropping any that would touch. */
function thin(labels: Drawing["labels"], width: number): Drawing["labels"] {
  const kept: Drawing["labels"] = [];
  let edge = Infinity;
  for (const label of [...labels].reverse()) {
    const half = label.text.length * 3.4;
    const x = Math.min(Math.max(label.x, half), width - half);
    if (x + half > edge - 10) continue;
    kept.push({ x, text: label.text });
    edge = x - half;
  }
  return kept;
}

function Plot({ label, count, least, height, ticks, axis, draw, tip }: PlotProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const [space, setSpace] = useState(0);
  const active = useSignal(-1);

  useLayoutEffect(() => {
    const element = scroller.current!;
    const measure = () => setSpace(element.clientWidth);
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(element);
    return () => watch.disconnect();
  }, []);

  const width = Math.max(space, count * least);
  useLayoutEffect(() => {
    active.value = -1;
    const element = scroller.current!;
    element.scrollLeft = element.scrollWidth;
  }, [width, count]);

  const drawing = space > 0 ? draw(width) : null;
  const total = HEAD + height + FOOT;

  const read = (event: PointerEvent) => {
    if (!drawing) return;
    const x = event.clientX - (event.currentTarget as HTMLElement).getBoundingClientRect().left;
    let nearest = 0;
    for (let i = 1; i < count; i++) if (Math.abs(drawing.xAt(i) - x) < Math.abs(drawing.xAt(nearest) - x)) nearest = i;
    active.value = nearest;
  };
  const press = (event: KeyboardEvent) => {
    const now = active.peek();
    const to = { ArrowLeft: Math.max(0, now - 1), ArrowRight: Math.min(count - 1, now + 1), Home: 0, End: count - 1, Escape: -1 }[event.key];
    if (to === undefined || (event.key === "Escape" && now < 0)) return;
    event.preventDefault();
    event.stopPropagation();
    active.value = to;
    const element = scroller.current!;
    if (to >= 0 && drawing) {
      const x = drawing.xAt(to);
      if (x < element.scrollLeft + 20 || x > element.scrollLeft + space - 20) element.scrollLeft = x - space / 2;
    }
  };

  return (
    <div class="chart-body">
      <svg class="chart-axis" width={axis} height={total} aria-hidden="true">
        {ticks.map(({ y, text }) => (
          <text key={text} x={axis - 10} y={HEAD + y + 4.5} text-anchor="end">
            {text}
          </text>
        ))}
      </svg>
      <div class="chart-scroll" ref={scroller} data-scrolls={width > space || undefined}>
        <div
          class="plot"
          style={{ width: `${width}px`, height: `${total}px` }}
          tabIndex={0}
          role="group"
          aria-roledescription="chart"
          aria-label={`${label}. Use the left and right arrow keys to read it.`}
          onPointerMove={(event) => (event.pointerType === "mouse" || event.pressure > 0) && read(event)}
          onPointerDown={read}
          onPointerLeave={(event) => event.pointerType === "mouse" && (active.value = -1)}
          onFocus={(event) => event.currentTarget.matches(":focus-visible") && active.peek() < 0 && (active.value = count - 1)}
          onBlur={() => (active.value = -1)}
          onKeyDown={press}
        >
          {drawing && (
            <svg width={width} height={total} aria-hidden="true">
              <g transform={`translate(0 ${HEAD})`}>
                {ticks.map(({ y, text }) => (
                  <path key={text} class={y === height ? "chart-base" : "chart-grid"} d={`M0 ${Math.round(y) + 0.5}H${width}`} />
                ))}
                {drawing.marks}
                {thin(drawing.labels, width).map(({ x, text }) => (
                  <text key={x} class="chart-label" x={x} y={height + 19} text-anchor="middle">
                    {text}
                  </text>
                ))}
                <Lift active={active} lift={drawing.lift} />
              </g>
            </svg>
          )}
        </div>
      </div>
      {drawing && <Tip active={active} drawing={drawing} tip={tip} axis={axis} space={space} scroller={scroller} />}
    </div>
  );
}

/* These two read the pointer signal, so moving across a chart never draws the chart again. */

function Lift({ active, lift }: { active: Signal<number>; lift: Drawing["lift"] }) {
  return active.value < 0 ? null : <>{lift(active.value)}</>;
}

const TIP = 92;

function Tip({ active, drawing, tip, axis, space, scroller }: { active: Signal<number>; drawing: Drawing; tip: PlotProps["tip"]; axis: number; space: number; scroller: { current: HTMLDivElement | null } }) {
  const i = active.value;
  const x = i < 0 ? 0 : axis + drawing.xAt(i) - (scroller.current?.scrollLeft ?? 0);
  const left = Math.min(Math.max(x, TIP), Math.max(TIP, axis + space - TIP));
  return (
    <div class="tip" role="status" hidden={i < 0} style={i < 0 ? undefined : { left: `${left}px`, top: `${HEAD + Math.max(0, drawing.topAt(i)) - 10}px` }}>
      {i >= 0 && tip(i)}
    </div>
  );
}

const monthLabel = (day: Day) => (day.slice(5, 7) === "01" ? `Jan ${day.slice(0, 4)}` : formatMonthShort(monthOf(day)));

/* ------------------------------------------------------------------ weeks, as a wall of windows */

/** A pointed window, standing on y. */
const windowPath = (x: number, y: number, w: number, h: number): string => {
  const f = (value: number) => value.toFixed(1);
  return `M${f(x)} ${f(y)}V${f(y - h * 0.5)}Q${f(x)} ${f(y - h * 0.74)} ${f(x + w / 2)} ${f(y - h)}Q${f(x + w)} ${f(y - h * 0.74)} ${f(x + w)} ${f(y - h * 0.5)}V${f(y)}Z`;
};

const CELL = 25;

/** Each column is a week and each window is a day, so the height is the number of days. */
export function WeekWall({ buckets, tip }: { buckets: Bucket[]; tip: (bucket: Bucket) => ComponentChildren }) {
  const height = CELL * 7;
  return (
    <Plot
      label="Days per week"
      count={buckets.length}
      least={8}
      height={height}
      axis={26}
      ticks={[0, 2, 4, 6].map((days) => ({ y: height - days * CELL, text: String(days) }))}
      tip={(i) => tip(buckets[i]!)}
      draw={(width) => {
        const slot = width / buckets.length;
        const w = Math.min(15, slot - Math.max(2, slot * 0.2));
        const xAt = (i: number) => slot * (i + 0.5);
        let trained = "";
        let rested = "";
        buckets.forEach((bucket, i) => {
          const x = xAt(i) - w / 2;
          for (let day = 0; day < bucket.trained + bucket.rested; day++) {
            const path = windowPath(x, height - day * CELL - 1, w, CELL - 3);
            if (day < bucket.trained) trained += path;
            else rested += path;
          }
        });
        return {
          xAt,
          topAt: (i) => height - (buckets[i]!.trained + buckets[i]!.rested) * CELL,
          marks: (
            <>
              <path class="mark" d={trained} />
              <path class="mark-rest" d={rested} />
            </>
          ),
          lift: (i) => <rect class="chart-lift" x={xAt(i) - Math.max(slot, 10) / 2} y={0} width={Math.max(slot, 10)} height={height} />,
          labels: buckets.flatMap((bucket, i) => (i > 0 && monthOf(bucket.from) !== monthOf(buckets[i - 1]!.from) ? { x: xAt(i), text: monthLabel(bucket.from) } : [])),
        };
      }}
    />
  );
}

/* ------------------------------------------------------------------ months, as columns */

const columnPath = (x: number, top: number, w: number, bottom: number): string => {
  const r = Math.min(4, w / 2, bottom - top);
  return `M${x} ${bottom}V${top + r}Q${x} ${top} ${x + r} ${top}H${x + w - r}Q${x + w} ${top} ${x + w} ${top + r}V${bottom}Z`;
};

export function MonthColumns({ buckets, tip }: { buckets: Bucket[]; tip: (bucket: Bucket) => ComponentChildren }) {
  const height = 150;
  const ticks = ticksBetween(0, Math.max(4, ...buckets.map((bucket) => bucket.trained)), 3, true);
  const top = ticks[ticks.length - 1]!;
  const y = (value: number) => height - (value / top) * height;
  return (
    <Plot
      label="Training days per month"
      count={buckets.length}
      least={14}
      height={height}
      axis={32}
      ticks={ticks.map((value) => ({ y: y(value), text: String(value) }))}
      tip={(i) => tip(buckets[i]!)}
      draw={(width) => {
        const slot = width / buckets.length;
        const w = Math.round(Math.min(24, slot - Math.max(2, slot * 0.25)));
        const xAt = (i: number) => slot * (i + 0.5);
        const shape = (i: number) => (buckets[i]!.trained ? columnPath(Math.round(xAt(i) - w / 2), y(buckets[i]!.trained), w, height) : "");
        return {
          xAt,
          topAt: (i) => y(buckets[i]!.trained) - (slot >= 26 ? 14 : 0),
          marks: (
            <>
              <path class="mark" d={buckets.map((_, i) => shape(i)).join("")} />
              {slot >= 26 &&
                buckets.map((bucket, i) => (
                  <text key={bucket.from} class="chart-value" x={xAt(i)} y={y(bucket.trained) - 7} text-anchor="middle">
                    {bucket.trained}
                  </text>
                ))}
            </>
          ),
          lift: (i) => <path class="mark-lift" d={shape(i)} />,
          labels: buckets.map((bucket, i) => ({ x: xAt(i), text: monthLabel(bucket.from) })),
        };
      }}
    />
  );
}

/* ------------------------------------------------------------------ one exercise over time */

/** Recorded sets as a solid line. The estimate is dashed and gray, because nobody lifted it. */
export function TrendLine({ points, unit, estimate, today, tip }: { points: Point[]; unit: string; estimate: boolean; today: Day; tip: (point: Point) => ComponentChildren }) {
  const height = 210;
  const values = points.flatMap((point) => (estimate && point.estimate !== null ? [point.value, point.estimate] : [point.value]));
  const ticks = ticksBetween(Math.min(...values), Math.max(...values), 4, unit !== "kg" && unit !== "lb");
  const [low, high] = [ticks[0]!, ticks[ticks.length - 1]!];
  const y = (value: number) => height - ((value - low) / (high - low)) * height;
  const days = points.map((point) => dayNumber(point.day));
  const [first, last] = [days[0]!, days[days.length - 1]!];
  const final = points[points.length - 1]!;
  return (
    <Plot
      label="Best set of every session"
      count={points.length}
      least={0}
      height={height}
      axis={46}
      ticks={ticks.map((value) => ({ y: y(value), text: number(value) }))}
      tip={(i) => tip(points[i]!)}
      draw={(width) => {
        const right = Math.max(44, `${number(final.value)} ${unit}`.length * 8 + 12);
        const xAt = (i: number) => 8 + (last === first ? 0.5 : (days[i]! - first) / (last - first)) * (width - 8 - right);
        const line = points.map((point, i) => `${i ? "L" : "M"}${xAt(i).toFixed(1)} ${y(point.value).toFixed(1)}`).join("");
        let dashed = "";
        points.forEach((point, i) => {
          if (point.estimate !== null) dashed += `${dashed ? "L" : "M"}${xAt(i).toFixed(1)} ${y(point.estimate).toFixed(1)}`;
        });
        const few = points.length <= 14;
        const end = points.length - 1;
        return {
          xAt,
          topAt: (i) => y(Math.max(points[i]!.value, estimate ? (points[i]!.estimate ?? 0) : 0)),
          marks: (
            <>
              {estimate && <path class="line-estimate" d={dashed} />}
              <path class="line" d={line} />
              {points.map((point, i) => (point.record || few || i === end) && <circle key={point.workoutId} class={point.record ? "dot" : "dot-plain"} cx={xAt(i)} cy={y(point.value)} r={point.record ? 5 : 4} />)}
              <text class="chart-value" x={xAt(end) + 11} y={y(final.value) + 5}>
                {number(final.value)} {unit}
              </text>
            </>
          ),
          lift: (i) => (
            <>
              <path class="chart-cross" d={`M${xAt(i).toFixed(1)} 0V${height}`} />
              {estimate && points[i]!.estimate !== null && <circle class="dot-estimate" cx={xAt(i)} cy={y(points[i]!.estimate!)} r={4} />}
              <circle class="dot-lift" cx={xAt(i)} cy={y(points[i]!.value)} r={6} />
            </>
          ),
          labels: dateLabels(first, last, today).map(({ day, text }) => ({ x: 8 + (last === first ? 0.5 : (day - first) / (last - first)) * (width - 8 - right), text })),
        };
      }}
    />
  );
}

/** The start of each month, or a few plain dates when the whole line is only weeks long. */
function dateLabels(first: number, last: number, today: Day): { day: number; text: string }[] {
  if (last - first <= 70) {
    const steps = Math.min(4, last - first);
    return Array.from({ length: steps + 1 }, (_, i) => {
      const day = Math.round(first + ((last - first) * i) / Math.max(1, steps));
      return { day, text: formatShort(dayFrom(day), today) };
    });
  }
  const labels: { day: number; text: string }[] = [];
  for (let month = addMonths(monthOf(dayFrom(first)), 1); dayNumber(`${month}-01`) <= last; month = addMonths(month, 1)) labels.push({ day: dayNumber(`${month}-01`), text: monthLabel(`${month}-01`) });
  return labels;
}

/** The shape of a trend, small enough for a list. The numbers are written next to it. */
export function Spark({ points }: { points: Point[] }) {
  if (points.length < 2) return <span class="spark" />;
  const values = points.map((point) => point.value);
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const first = dayNumber(points[0]!.day);
  const span = Math.max(1, dayNumber(points[points.length - 1]!.day) - first);
  const at = (point: Point) => `${(3 + ((dayNumber(point.day) - first) / span) * 90).toFixed(1)} ${(high === low ? 14 : 25 - ((point.value - low) / (high - low)) * 22).toFixed(1)}`;
  const end = at(points[points.length - 1]!).split(" ");
  return (
    <svg class="spark" width="96" height="28" viewBox="0 0 96 28" aria-hidden="true">
      <path d={`M${points.map(at).join("L")}`} />
      <circle cx={end[0]} cy={end[1]} r="3" />
    </svg>
  );
}
