/* What a chart says in words: the status line's summary of what it draws, and the text alternative a screen reader
 * reads in place of the canvas, with the values the chart shows, as the engine wrote them. */

import type {
  CandleData,
  ChartFrameData,
  HistogramSeries,
  PointSeries,
  SeriesData,
} from "#frame/chart-data.ts";
import { groupedKinds } from "#layout/chart.ts";
import type { LayoutChart } from "#layout/chart.ts";

import { bucketTitle } from "./model-candles.ts";
import { stepKindOf, stepsOf } from "./model-waterfall.ts";
import type { CategoryData } from "./model-types.ts";
import { unreadProblem } from "./group-limits.ts";
import { hiddenLabels } from "./series-keys.ts";

const count = new Intl.NumberFormat("en-US");

/** The most groups or series a text alternative lists; the rest are counted. */
const mostListed = 40;

/** What a summary or text alternative is made from. */
interface SummaryInput {
  readonly chart: LayoutChart;
  readonly frame: ChartFrameData | null;
  readonly categories: CategoryData | null;
  readonly zoomed: boolean;
  /** Drawings whose anchors the axis cannot place, as after the x column changed. */
  readonly unplaced: number;
  /** Why the chart draws its groups' data as nothing, such as a waterfall whose steps miss its total: the model's
   * message in place of its plot. */
  readonly refused?: string | null;
}

function groupsKind(chart: LayoutChart): boolean {
  return groupedKinds.has(chart.kind);
}

/** The sum of whole counts. */
function sum(values: Iterable<number>): number {
  let total = 0;
  for (const value of values) {
    total += value;
  }
  return total;
}

/** A count of dots, in words. */
function dots(total: number): string {
  return `${count.format(total)} ${total === 1 ? "dot" : "dots"}`;
}

/** How much a frame draws of the series shown, not those `hidden`: points, dots, bins or candles. */
function drawnOf(frame: ChartFrameData, hidden: readonly string[]): string {
  const { content } = frame;
  const lengths = (
    series: readonly { readonly label: string; readonly x: Float64Array }[],
  ): number => sum(series.filter((one) => !hidden.includes(one.label)).map((one) => one.x.length));
  switch (content.kind) {
    case "series": {
      return `${count.format(lengths(content.series))} points drawn`;
    }
    case "histogram": {
      return `${count.format(content.series[0]?.counts.length ?? 0)} bins`;
    }
    case "points": {
      return dots(lengths(content.series));
    }
    case "density": {
      return `${count.format(sum(content.counts))} points`;
    }
    case "candles": {
      return `${count.format(content.candles.from.length)} ${content.candles.interval} candles`;
    }
    default: {
      return content satisfies never;
    }
  }
}

/** The groups a chart shows, each with its index: not those hidden, nor a waterfall's steps of a kind its legend
 * hides, a rise or a fall told as the waterfall draws it, from the running totals. */
function shownGroups(
  chart: LayoutChart,
  data: CategoryData,
): readonly { readonly category: string; readonly index: number }[] {
  const { hidden } = chart;
  const [first, runs] = data.series;
  const steps =
    chart.kind === "waterfall" && first !== undefined && runs !== undefined
      ? stepsOf(first, runs)
      : [];
  return data.categories
    .map((category, index) => ({ category, index }))
    .filter(
      ({ category, index }) =>
        !hidden.includes(category) && !hidden.includes(stepKindOf(steps[index] ?? null)),
    );
}

/** What the chart draws of the groups and series shown, or why it draws none, or that it is loading. */
function drawn({ chart, frame, categories, refused = null }: SummaryInput): string {
  if (categories !== null && groupsKind(chart)) {
    const shown = shownGroups(chart, categories);
    return (
      unreadProblem(chart.kind, categories.unread) ??
      refused ??
      `${count.format(shown.length)} groups`
    );
  }
  if (frame === null) {
    return "loading…";
  }
  const what = drawnOf(frame, hiddenLabels(chart, frame));
  // The engine bins a density by value, so its axis is linear, though the dots it stands for were on a log one.
  const linear = frame.content.kind === "density" && chart.log_y && !chart.compare;
  return linear ? `${what}, on a linear axis` : what;
}

/** The status line's summary: what the chart draws, whether it is zoomed, drawings it cannot place, and events past
 * those marked. */
function chartSummary(input: SummaryInput): string {
  const what = drawn(input);
  if (what === "loading…") {
    return what;
  }
  const zoomed = input.zoomed ? ", zoomed in" : "";
  const { unplaced, frame } = input;
  const note =
    unplaced === 0
      ? ""
      : `, ${String(unplaced)} ${unplaced === 1 ? "drawing" : "drawings"} not placed`;
  const events =
    frame === null || frame.eventsTotal <= frame.events.length
      ? ""
      : `, ${count.format(frame.events.length)} of ${count.format(frame.eventsTotal)} events marked`;
  return `${what}${zoomed}${note}${events}`;
}

/** The first and last value a series shows, with their x. */
function seriesWords(series: SeriesData): string {
  const first = series.yText.findIndex((text) => text !== null);
  const last = series.yText.findLastIndex((text) => text !== null);
  if (first === -1) {
    return `${series.label}: no values shown`;
  }
  const at = (index: number): string =>
    `${series.yText[index] ?? ""} at ${series.xText[index] ?? ""}`;
  return `${series.label}: from ${at(first)} to ${at(last)}`;
}

/** The dots with the lowest and highest y, a dot with no y reaching neither, or null where no dot has one. */
function extremes(ys: Float64Array): readonly [number, number] | null {
  const first = ys.findIndex((y) => Number.isFinite(y));
  if (first === -1) {
    return null;
  }
  let [low, high] = [first, first];
  for (let dot = first + 1; dot < ys.length; dot += 1) {
    const y = ys[dot] ?? Number.NaN;
    low = y < (ys[low] ?? 0) ? dot : low;
    high = y > (ys[high] ?? 0) ? dot : high;
  }
  return [low, high];
}

/** A scatter series' dots: how many, and the lowest and highest y they reach, with the ids of the dots there. */
function dotWords(series: PointSeries): string {
  const reached = extremes(series.y);
  if (reached === null) {
    return `${series.label}: no dots shown`;
  }
  const [low, high] = reached;
  const at = (dot: number): string => {
    const id = series.idText[dot] ?? null;
    return `${series.yText[dot] ?? ""}${id === null ? "" : ` (${id})`}`;
  };
  const where = low === high ? `at ${at(low)}` : `from ${at(low)} to ${at(high)}`;
  return `${series.label}: ${dots(series.y.length)}, ${where}`;
}

/** Each group's values, as a table would read them: the groups, series and a waterfall's kinds of step shown, not
 * those hidden; and a pie's share of the whole only while every slice is shown, as the pie notes it. */
function groupWords(chart: LayoutChart, data: CategoryData): readonly string[] {
  const { hidden } = chart;
  const whole = !data.categories.some((category) => hidden.includes(category));
  const series = data.series.filter(
    (shown, index) => !hidden.includes(shown.label) && (whole || index !== data.share),
  );
  return shownGroups(chart, data)
    .slice(0, mostListed)
    .map(({ category, index }) => {
      const values = series.map((shown) => `${shown.label} ${shown.texts[index] ?? ""}`);
      return `${category}: ${values.join(", ")}`;
    });
}

/** A histogram series' rows, and its fullest bin, by the bin's bounds as the engine wrote them. */
function binWords(series: HistogramSeries): string {
  let fullest = -1;
  for (const [bin, rows] of series.counts.entries()) {
    fullest = rows > (series.counts[fullest] ?? 0) ? bin : fullest;
  }
  const rows = sum(series.counts);
  if (fullest === -1) {
    return `${series.label}: no rows shown`;
  }
  const bounds = `${series.fromText[fullest] ?? ""} to ${series.toText[fullest] ?? ""}`;
  const most = count.format(series.counts[fullest] ?? 0);
  return `${series.label}: ${count.format(rows)} rows, the most, ${most}, from ${bounds}`;
}

/** A density's dots, and the x axis's ends it spans, as its ticks label them. */
function densityWords(frame: ChartFrameData, dotsShown: number): string {
  const [first, last] = [frame.ticks[0]?.label, frame.ticks.at(-1)?.label];
  const across = first === undefined || last === undefined ? "" : `, from ${first} to ${last}`;
  return `${dots(dotsShown)} drawn as a density${across}`;
}

/** A candle chart's first open and last close. */
function candleWords(candles: CandleData): readonly string[] {
  const last = candles.from.length - 1;
  return last < 0
    ? []
    : [
        `${bucketTitle(candles.interval, candles.xText[0] ?? "")}: opens at ${candles.openText[0] ?? ""}`,
        `${bucketTitle(candles.interval, candles.xText[last] ?? "")}: closes at ${candles.closeText[last] ?? ""}`,
      ];
}

/** The series of `all` shown, not hidden, as many as a text alternative lists. */
function shownOf<TSeries extends { readonly label: string }>(
  all: readonly TSeries[],
  hidden: readonly string[],
): TSeries[] {
  return all.filter((series) => !hidden.includes(series.label)).slice(0, mostListed);
}

/** The values a frame shows, in words: of the series shown, not those hidden. */
function frameWords(frame: ChartFrameData | null, hidden: readonly string[]): readonly string[] {
  if (frame === null) {
    return [];
  }
  const { content } = frame;
  switch (content.kind) {
    case "series": {
      return shownOf(content.series, hidden).map((series) => seriesWords(series));
    }
    case "points": {
      return shownOf(content.series, hidden).map((series) => dotWords(series));
    }
    case "histogram": {
      return shownOf(content.series, hidden).map((series) => binWords(series));
    }
    case "density": {
      return [densityWords(frame, sum(content.counts))];
    }
    case "candles": {
      return candleWords(content.candles);
    }
    default: {
      return content satisfies never;
    }
  }
}

/** What the chart shows, for a screen reader: its summary, then its values, unless it refused to draw them. */
function chartWords(input: SummaryInput): string {
  const { chart, frame, categories, refused = null } = input;
  const grouped = categories !== null && groupsKind(chart) && categories.unread === undefined;
  if (grouped && refused !== null) {
    return chartSummary(input);
  }
  const values = grouped
    ? groupWords(chart, categories)
    : frameWords(frame, hiddenLabels(chart, frame));
  return [chartSummary(input), ...values].join(". ");
}

export { chartSummary, chartWords };
export type { SummaryInput };
