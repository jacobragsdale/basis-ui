/* What the pointer's unit tests read charts from: a layout's chart, a chart frame without ticks, a model of it in the
 * light scheme's colours with every character 6 px wide, and series, candles and days to build frames of. */

import { chartModel } from "#chart/model.ts";
import type { CategoryData, ChartModel } from "#chart/model-types.ts";
import type { ChartContent, ChartFrameData, SeriesData } from "#frame/chart-data.ts";
import type { LayoutChart } from "#layout/chart.ts";
import { parseLayout } from "#layout/layout.ts";
import type { LayoutInput } from "#layout/layout.ts";
import { plainChartColors } from "#theme/tokens.ts";

const characterWidth = 6;
const defaultWidth = 400;
const defaultHeight = 300;
const lastX = 10;

/** Every character 6 px wide. */
function measure(text: string): number {
  return text.length * characterWidth;
}

/** A chart as the layout's schema fills it in. */
function chartOf(chart: NonNullable<LayoutInput["chart"]>): LayoutChart {
  const layout = parseLayout({ chart });
  if (layout.chart === null) {
    throw new Error("The layout has no chart.");
  }
  return layout.chart;
}

/** A chart frame of `content` over x from `xFrom` to `xTo`, without ticks. */
function frameOf(content: ChartContent, { xFrom = 0, xTo = lastX } = {}): ChartFrameData {
  return {
    configVersion: 0n,
    content,
    events: [],
    eventsTotal: 0,
    extentFrom: xFrom,
    extentTo: xTo,
    fits: [],
    loadVersion: 1n,
    pushed: false,
    sourceAsOfMicros: 0n,
    ticks: [],
    viewId: 1,
    xFrom,
    xTo,
  };
}

/** What a model draws, and at what size: 400 by 300 pixels by default. */
interface ModelData {
  readonly frame?: ChartFrameData;
  readonly categories?: CategoryData;
  readonly width?: number;
  readonly height?: number;
}

/** The draw model of `chart` over a frame or a grouped view's categories. */
function modelOf(chart: LayoutChart, data: ModelData): ChartModel {
  return chartModel({
    categories: data.categories ?? null,
    chart,
    colors: plainChartColors,
    frame: data.frame ?? null,
    height: data.height ?? defaultHeight,
    measure,
    muted: "#999999",
    width: data.width ?? defaultWidth,
  });
}

/** A series at the given x positions, with null for a gap, each x written as "day N" and dated from 2024-01-01. */
function pointsOf(
  label: string,
  points: readonly (readonly [number, number | null])[],
): SeriesData {
  return {
    column: "close",
    key: "",
    label,
    right: false,
    x: Float64Array.from(points, ([x]) => x),
    xJson: points.map(([x]) => JSON.stringify(`2024-01-${String(x + 1).padStart(2, "0")}`)),
    xText: points.map(([x]) => `day ${String(x)}`),
    y: Float64Array.from(points, ([, y]) => y ?? Number.NaN),
    yText: points.map(([, y]) => (y === null ? null : y.toFixed(2))),
  };
}

/** Day 0 to day 9. */
const days = Array.from({ length: lastX }, (_day, day) => day);

export { chartOf, days, frameOf, measure, modelOf, pointsOf };
