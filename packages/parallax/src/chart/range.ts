/* Zooming and panning a chart's x range, and the filters a brushed range selects, worked out without the DOM so that
 * tests can check them. */

import type { ChartFrameData } from "#frame/chart-data.ts";
import type { LayoutFilter, LayoutScalar } from "#layout/layout.ts";

/** An x range in axis positions. */
type Range = readonly [number, number];

/** The smallest share of the full range a zoom may reach. */
const minShare = 1e-6;

/** Keeps `range` within `full`, at least its smallest share wide, moving it rather than shrinking it at the edges. */
function clamp(range: Range, full: Range | null): Range {
  if (full === null) {
    return range;
  }
  const span = Math.min(
    full[1] - full[0],
    Math.max(range[1] - range[0], (full[1] - full[0]) * minShare),
  );
  const from = Math.min(Math.max(range[0], full[0]), full[1] - span);
  return [from, from + span];
}

/** How a zoom moves a range: around which axis position, by what factor, and within what full range. */
interface Zoom {
  readonly anchor: number;
  /** Below 1 zooms in, above 1 out. */
  readonly factor: number;
  readonly full: Range | null;
}

/** Zooms `range` by `factor` around `anchor`: below 1 zooms in, above 1 out. Null when it reaches the full range. */
function zoomRange(range: Range, { anchor, factor, full }: Zoom): Range | null {
  const next = clamp(
    [anchor - (anchor - range[0]) * factor, anchor + (range[1] - anchor) * factor],
    full,
  );
  return full !== null && next[0] <= full[0] && next[1] >= full[1] ? null : next;
}

/** Moves `range` by `delta` axis units, staying within the full range. */
function panRange(range: Range, delta: number, full: Range | null): Range {
  return clamp([range[0] + delta, range[1] + delta], full);
}

/** A JSON scalar, or undefined for a missing value or anything else. */
function scalar(json: string | null | undefined): LayoutScalar | undefined {
  if (json === null || json === undefined) {
    return undefined;
  }
  const value: unknown = JSON.parse(json);
  return typeof value === "string" || typeof value === "number" || typeof value === "boolean"
    ? value
    : undefined;
}

/** A drawn point a brush covers: its place on the axis, and its exact value there. */
interface Covered {
  readonly x: number;
  readonly json: string | null;
}

/** The drawn points of the shown series inside `[from, to]`; none on a chart that draws no lines or areas. */
function pointsIn(
  { content }: ChartFrameData,
  hidden: readonly string[],
  [from, to]: Range,
): Covered[] {
  const series = content.kind === "series" ? content.series : [];
  return series
    .filter((line) => !hidden.includes(line.label))
    .flatMap((line) =>
      [...line.x.entries()]
        .filter(([i, x]) => x >= from && x <= to && (line.yText[i] ?? null) !== null)
        .map(([i, x]) => ({ json: line.xJson[i] ?? null, x })),
    );
}

/** A brushed range's selection: the filters that select it, and the x range it covers, which the band snaps to. */
interface Brushed {
  readonly filters: readonly LayoutFilter[];
  readonly range: Range;
}

/** What a brush selects among: the x column's name, the series hidden, and the range brushed, either way round. */
interface Brush {
  readonly column: string;
  readonly hidden: readonly string[];
  readonly range: Range;
}

/**
 * What a brushed x range selects on a line or area chart: from the first drawn point inside it to the last. Each bound
 * is the exact value the engine sent, so a linked view's rows are those the chart drew there, and the band snaps to the
 * selection so that it shows exactly what was selected. Null if nothing is selected.
 */
function brushFilters(frame: ChartFrameData, { column, hidden, range }: Brush): Brushed | null {
  const ordered: Range = range[0] <= range[1] ? range : [range[1], range[0]];
  const points = pointsIn(frame, hidden, ordered).toSorted((left, right) => left.x - right.x);
  const [first, last] = [points[0], points.at(-1)];
  if (first === undefined || last === undefined) {
    return null;
  }
  const [low, high] = [scalar(first.json), scalar(last.json)];
  if (low === undefined || high === undefined) {
    return null;
  }
  return {
    filters: [
      { column, columns: [], op: "ge", value: low, values: [] },
      { column, columns: [], op: "le", value: high, values: [] },
    ],
    range: [first.x, last.x],
  };
}

export { brushFilters, panRange, scalar, zoomRange };
export type { Brush, Brushed, Range, Zoom };
