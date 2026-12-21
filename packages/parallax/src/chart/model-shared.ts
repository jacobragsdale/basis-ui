/* What the draw model's builders share: the plot's padding and gutters, value scales and axes, series colours, the
 * legend, and the model of a chart with nothing to draw.
 *
 * Marks follow fixed specs: 2 px lines with an area wash at 10 % opacity, bars and columns at most 24 px thick with
 * 4 px rounded data ends and square baselines, a 2 px surface gap between touching bars and cells, and hairline
 * gridlines. Series take the categorical colours in a fixed order by their place in the data, never cycled, so hiding
 * one never repaints the others; series past the eighth are drawn in the muted colour. */

import type {
  ChartModel,
  LegendEntry,
  ModelInput,
  Rect,
  Scale,
  ValueAxis,
  ValueTick,
} from "./model-types.ts";
import { plain, styleOf, styledTicks } from "./axis-styles.ts";
import type { AxisStyle } from "./axis-styles.ts";
import { linearScale, logDomain, logScale, niceDomain, pixel, valueTicks } from "./scale.ts";
import { hiddenLabels } from "./series-keys.ts";

/** The padding around the plot, and a compact chart's. */
const pad = 8;
const compactPad = 4;
/** The room a label beside the plot takes past its own width: its gap from the plot, and from the canvas's edge. */
const labelRoom = 8;
/** The x axis's height under the plot. */
const xAxisHeight = 22;
/** The thickest a bar of a grouped view is drawn, so that a big chart's bars are solid but a few bars don't fill it. */
const maxBar = 56;
/** The widest a candle or an x-axis column is drawn. */
const maxColumn = 24;
/** A column's share of the space it has. */
const columnShare = 0.7;
/** The longest a turned category label is drawn, in pixels. */
const maxLabel = 120;
/** The surface gap between touching bars and cells. */
const gap = 2;
/** About one tick on a value axis every this many pixels. */
const pixelsPerTick = 56;
const ticksPerPixel = 1 / pixelsPerTick;
/** A label's height where labels stack down the side, unless the theme gives one. */
const defaultLineHeight = 16;
/** A series' line width, unless the theme gives one. */
const defaultLineWidth = 2;

/** The height of a line of label text, the theme's. */
function lineHeightOf(input: Pick<ModelInput, "lineHeight">): number {
  return input.lineHeight ?? defaultLineHeight;
}

/** A series' line width, the theme's. */
function lineWidthOf(input: Pick<ModelInput, "lineWidth">): number {
  return input.lineWidth ?? defaultLineWidth;
}

const count = new Intl.NumberFormat("en-US");

/** A value axis's pixels from its lowest value to its highest: bottom to top, or top to bottom when it is reversed. */
function upward(
  bottom: number,
  top: number,
  reversed: boolean | undefined,
): readonly [number, number] {
  return reversed === true ? [top, bottom] : [bottom, top];
}

/** The padding around the plot. */
function padOf(input: ModelInput): number {
  return input.compact === true ? compactPad : pad;
}

/** Whether a group is drawn faint, because another is selected. */
function dimmed(input: ModelInput, label: string): boolean {
  const selected = input.selected ?? null;
  return selected !== null && selected !== label;
}

function seriesColor(input: ModelInput, index: number): string {
  return input.colors.series[index] ?? input.muted;
}

/** Whether the series or group labelled `label` is hidden: by its key or its label, as `hiddenLabels` reads the layout. */
function hidden(input: ModelInput, label: string): boolean {
  return hiddenLabels(input.chart, input.frame).includes(label);
}

/** A polyline's runs between breaks, as pixel pairs; values a scale cannot place, such as zero on a log axis, break it
 * too. */
function segmentsOf(
  xs: Float64Array,
  ys: Float64Array,
  { x, y }: { readonly x: Scale; readonly y: Scale },
): Float64Array[] {
  const segments: Float64Array[] = [];
  let current: number[] = [];
  const close = (): void => {
    if (current.length > 0) {
      segments.push(Float64Array.from(current));
    }
    current = [];
  };
  for (let point = 0; point < xs.length; point += 1) {
    const value = ys[point] ?? Number.NaN;
    if (Number.isNaN(value) || (y.log && value <= 0)) {
      close();
    } else {
      current.push(pixel(x, xs[point] ?? 0), pixel(y, value));
    }
  }
  close();
  return segments;
}

/** A series a legend names: its label, and the key `hidden` holds for it, if that is not the label. */
type Named = string | { readonly label: string; readonly key: string };

/** A legend entry per series, in the series' colours. */
function seriesEntries(
  input: ModelInput,
  names: readonly Named[],
  shape: LegendEntry["shape"],
): LegendEntry[] {
  return names.map((name, i) => {
    const label = typeof name === "string" ? name : name.label;
    return {
      color: seriesColor(input, i),
      hidden: hidden(input, label),
      label,
      shape,
      ...(typeof name === "string" ? {} : { key: name.key }),
    };
  });
}

/** A legend, when there is more than one series to tell apart. */
function legendOf(
  input: ModelInput,
  labels: readonly string[],
  shape: LegendEntry["shape"],
): readonly LegendEntry[] {
  return labels.length < 2 ? [] : seriesEntries(input, labels, shape);
}

function extent(values: Iterable<number>, positive: boolean): readonly [number, number] | null {
  let [low, high] = [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY];
  for (const value of values) {
    if (Number.isFinite(value) && (!positive || value > 0)) {
      low = Math.min(low, value);
      high = Math.max(high, value);
    }
  }
  return low <= high ? [low, high] : null;
}

/** The pixels a value scale spans, and whether it reaches zero. */
interface ScaleSpan {
  readonly range: readonly [number, number];
  readonly zero: boolean;
}

/** A value scale over `values` for the plot's height, logarithmic if asked and possible. */
function valueScale(
  input: ModelInput,
  values: readonly number[],
  { range, zero }: ScaleSpan,
): Scale {
  const ticks = Math.max(2, Math.abs(range[0] - range[1]) * ticksPerPixel);
  // Percentage changes run through zero and below it: a comparison is never on a log scale.
  if (input.chart.log_y && !input.chart.compare) {
    const positive = extent(values, true);
    if (positive !== null) {
      // What grows from a baseline, bars and areas, starts under its smallest value, so that it shows.
      return logScale(logDomain(positive[0], positive[1], zero), range);
    }
  }
  const all = extent(values, false) ?? [0, 1];
  return linearScale(niceDomain(all[0], all[1], { count: ticks, zero }), range);
}

/** The style a plotted column's format gives its axis; a comparison's percentage changes are plain. */
function columnStyle(input: ModelInput, column: string | undefined): AxisStyle {
  return input.chart.compare || column === undefined ? plain : styleOf(input.formats?.[column]);
}

/** How an axis's labels read: a suffix after each, such as a comparison's `%`, and the plotted column's style. */
interface AxisOptions {
  readonly suffix?: string;
  readonly style?: AxisStyle;
}

function axis(
  side: "left" | "right",
  scale: Scale,
  { suffix = "", style = plain }: AxisOptions = {},
): ValueAxis {
  const tickCount = Math.max(2, Math.abs(scale.range[0] - scale.range[1]) * ticksPerPixel);
  const ticks =
    style.kind === "plain" || scale.log
      ? valueTicks(scale, tickCount)
      : styledTicks(scale, tickCount, style);
  return {
    scale,
    side,
    ticks:
      suffix === ""
        ? ticks
        : ticks.map((tick) => ({
            label: `${tick.label}${suffix}`,
            px: tick.px,
            value: tick.value,
          })),
  };
}

/** The width the widest of `labels` takes beside the plot. */
function besidePlot(input: ModelInput, labels: readonly string[]): number {
  const widest = Math.max(0, ...labels.map((label) => input.measure(label)));
  return Math.ceil(widest) + Math.max(labelRoom, padOf(input) + 2);
}

function gutter(input: ModelInput, ticks: readonly ValueTick[]): number {
  return besidePlot(
    input,
    ticks.map((tick) => tick.label),
  );
}

/** The ticks a plot's gutters must hold, and the x axis's height under it. */
interface Gutters {
  readonly left: readonly ValueTick[];
  readonly right: readonly ValueTick[] | null;
  readonly xAxis?: number;
}

/** The plot area once the value axes' labels have room, the top one's upper half too, over an x axis `xAxis` pixels
 * tall. */
function plotFor(input: ModelInput, { left, right, xAxis = xAxisHeight }: Gutters): Rect {
  const padding = padOf(input);
  const top = Math.max(padding, lineHeightOf(input) / 2);
  const x = gutter(input, left);
  const width = input.width - x - (right === null ? padding : gutter(input, right));
  return {
    height: Math.max(1, input.height - top - xAxis),
    width: Math.max(1, width),
    x,
    y: top,
  };
}

/** Re-ranges a scale onto a new pixel range, keeping its domain. */
function onto(scale: Scale, range: readonly [number, number]): Scale {
  return scale.log ? logScale(scale.domain, range) : linearScale(scale.domain, range);
}

/** The model of a chart with nothing to draw, which says `message` instead. */
function emptyModel(input: ModelInput, message: string): ChartModel {
  const padding = padOf(input);
  const plot = {
    height: Math.max(1, input.height - padding - xAxisHeight),
    width: Math.max(1, input.width - 2 * padding),
    x: padding,
    y: padding,
  };
  return {
    empty: message,
    events: [],
    height: input.height,
    legend: [],
    marks: [],
    plot,
    width: input.width,
    x: null,
    xTicks: [],
    yAxes: [],
    yLabels: [],
  };
}

/** The ramp step for a share of the most, `0 < share <= 1`. */
function rampColor(ramp: readonly string[], share: number): string {
  const step = Math.min(ramp.length - 1, Math.max(0, Math.ceil(share * ramp.length) - 1));
  return ramp[step] ?? ramp.at(-1) ?? "#000000";
}

/** A column's width in `space` pixels: most of it, at least a pixel and at most `maxColumn`. */
function columnWidth(space: number): number {
  return Math.max(1, Math.min(maxColumn, space * columnShare));
}

export {
  axis,
  besidePlot,
  columnStyle,
  columnWidth,
  count,
  dimmed,
  emptyModel,
  extent,
  gap,
  gutter,
  hidden,
  legendOf,
  lineHeightOf,
  lineWidthOf,
  maxBar,
  maxLabel,
  onto,
  padOf,
  pad,
  plotFor,
  rampColor,
  segmentsOf,
  seriesColor,
  seriesEntries,
  upward,
  valueScale,
  xAxisHeight,
};
export type { Gutters, Named, ScaleSpan };
