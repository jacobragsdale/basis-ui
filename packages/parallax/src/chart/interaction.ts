/* What the crosshair reads, worked out without the DOM so that tests can check it: the series' points at an axis
 * position, and the events read beside them. The mark under the pointer is in `marks-at.ts`. */

import type { ChartFrameData, SeriesData } from "#frame/chart-data.ts";

import type { ChartModel, Scale } from "./model-types.ts";
import { pixel } from "./scale.ts";

/** A row of a tooltip: the value leads, the label follows, the series' colour keys it. */
interface TipRow {
  readonly value: string;
  readonly label: string;
  readonly color: string | null;
}

/** What the crosshair or the pointer reads. */
interface Reading {
  readonly title: string;
  readonly rows: readonly TipRow[];
  /** The x the crosshair snapped to, in pixels, or null for a mark without one. */
  readonly crosshair: number | null;
}

/** Where the crosshair reads: the axis position, and the series hidden from the plot, by their legend labels. */
interface ReadAt {
  readonly hidden: readonly string[];
  readonly x: number;
}

/** How far from the crosshair, in pixels, another series' point may be and still be read. */
const near = 6;

/** The first index in `[0, high)` of sorted `xs` whose value `before` refuses, by bisection. */
function bisect(xs: Float64Array, high: number, before: (value: number) => boolean): number {
  let [low, top] = [0, high];
  while (low < top) {
    const middle = Math.floor((low + top) / 2);
    if (before(xs[middle] ?? 0)) {
      low = middle + 1;
    } else {
      top = middle;
    }
  }
  return low;
}

/** The index of the value in sorted `xs` nearest to `x`, or -1 if there is none. */
function nearestIndex(xs: Float64Array, x: number): number {
  if (xs.length === 0) {
    return -1;
  }
  const low = bisect(xs, xs.length - 1, (value) => value < x);
  const before = low - 1;
  return before >= 0 && Math.abs((xs[before] ?? 0) - x) <= Math.abs((xs[low] ?? 0) - x)
    ? before
    : low;
}

/** A line with text per point. */
interface Points {
  readonly x: Float64Array;
  readonly yText: readonly (string | null)[];
}

/** Whether point `i` of `points` is drawn, rather than a break between segments. */
function drawn(points: Points, i: number): boolean {
  return (points.yText[i] ?? null) !== null;
}

/** The first drawn point at or left of `i`, or -1. */
function drawnLeftOf(points: Points, i: number): number {
  let left = i;
  while (left >= 0 && !drawn(points, left)) {
    left -= 1;
  }
  return left;
}

/** The first drawn point at or right of `i`, or past the end. */
function drawnRightOf(points: Points, i: number): number {
  let right = i;
  while (right < points.x.length && !drawn(points, right)) {
    right += 1;
  }
  return right;
}

/** The index of the drawn point of `points` nearest `x`, skipping breaks, or -1 if there is none. */
function nearestDrawn(points: Points, x: number): number {
  const i = nearestIndex(points.x, x);
  if (i < 0) {
    return -1;
  }
  const [left, right] = [drawnLeftOf(points, i), drawnRightOf(points, i)];
  if (right >= points.x.length) {
    return left;
  }
  return left >= 0 && Math.abs((points.x[left] ?? 0) - x) <= Math.abs((points.x[right] ?? 0) - x)
    ? left
    : right;
}

/** A shown series of a line or area chart, with its legend colour. */
interface Shown {
  readonly series: SeriesData;
  readonly color: string | null;
}

/** Where the crosshair snapped: its axis position on `scale`, and the colour of a chart's one line. */
interface Snapped {
  readonly scale: Scale;
  readonly at: number;
  readonly lone: string | null;
}

/** The series shown, with their legend colours: not hidden, and with points. */
function shownSeries(
  series: readonly SeriesData[],
  model: ChartModel,
  hidden: readonly string[],
): Shown[] {
  const colors = new Map(model.legend.map((entry) => [entry.label, entry.color]));
  return series
    .map((line): Shown => ({ color: colors.get(line.label) ?? null, series: line }))
    .filter(({ series: line }) => !hidden.includes(line.label) && line.x.length > 0);
}

/** The drawn point nearest `x` of any shown series, and its title. */
function snapped(
  shown: readonly Shown[],
  x: number,
): { readonly at: number; readonly title: string } | null {
  let best: { readonly at: number; readonly title: string } | null = null;
  for (const { series } of shown) {
    const i = nearestDrawn(series, x);
    const at = series.x[i];
    if (at !== undefined && (best === null || Math.abs(at - x) < Math.abs(best.at - x))) {
      best = { at, title: series.xText[i] ?? "" };
    }
  }
  return best;
}

/** A shown series' row at the crosshair's position, or none without a drawn point within a few pixels. */
function seriesRow({ series, color }: Shown, { scale, at, lone }: Snapped): TipRow[] {
  const i = nearestDrawn(series, at);
  const [point, value] = [series.x[i], series.yText[i]];
  if (
    point === undefined ||
    value === null ||
    value === undefined ||
    Math.abs(pixel(scale, point) - pixel(scale, at)) > near
  ) {
    return [];
  }
  const label = point === at ? series.label : `${series.label}, ${series.xText[i] ?? ""}`;
  return [{ color: color ?? lone, label, value }];
}

/** The colour of a chart's first line, for a series without a legend colour of its own. */
function loneColor(model: ChartModel): string | null {
  return model.marks.find((mark) => mark.kind === "line")?.color ?? null;
}

/** What the crosshair reads at axis position `x` on a line or area chart. */
function readSeries(
  frame: ChartFrameData,
  model: ChartModel,
  { hidden, x }: ReadAt,
): Reading | null {
  const { content } = frame;
  const scale = model.x;
  if (content.kind !== "series" || scale === null) {
    return null;
  }
  const shown = shownSeries(content.series, model, hidden);
  const point = snapped(shown, x);
  if (point === null) {
    return null;
  }
  const at = { at: point.at, lone: loneColor(model), scale };
  return {
    crosshair: pixel(scale, point.at),
    rows: shown.flatMap((line) => seriesRow(line, at)),
    title: point.title,
  };
}

/** The events within a few pixels of axis position `x`. */
function eventRows(_frame: ChartFrameData, model: ChartModel, x: number): TipRow[] {
  const scale = model.x;
  if (scale === null) {
    return [];
  }
  const px = pixel(scale, x);
  return model.events
    .filter((event) => Math.abs(event.px - px) <= near)
    .map((event) => ({ color: null, label: event.xText, value: event.text }));
}

export { categoryAt, markAt } from "./marks-at.ts";
export { eventRows, nearestDrawn, nearestIndex, readSeries };
export type { ReadAt, Reading, TipRow };
