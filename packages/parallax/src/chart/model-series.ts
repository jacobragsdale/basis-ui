/* The draw model of a line or area chart: each series' line on the left or right axis, an area's wash down to its
 * baseline, and the events along its bottom. */

import type { ChartContent, ChartFrameData, SeriesData } from "#frame/chart-data.ts";

import {
  axis,
  columnStyle,
  hidden,
  onto,
  padOf,
  plotFor,
  segmentsOf,
  seriesColor,
  seriesEntries,
  upward,
  valueScale,
  xAxisHeight,
} from "./model-shared.ts";
import type {
  ChartModel,
  EventMark,
  LegendEntry,
  Mark,
  ModelInput,
  Rect,
  Scale,
} from "./model-types.ts";
import { linearScale, pixel } from "./scale.ts";
import { seriesKey, seriesLabel } from "./series-keys.ts";

/** A series' line width. */
const lineWidth = 2;

/** A series shown, and its place among all the series, which picks its colour. */
interface Visible {
  readonly series: SeriesData;
  readonly i: number;
}

/** The plot of a line chart, and its value scales. */
interface LineAxes {
  readonly plot: Rect;
  readonly left: Scale;
  readonly right: Scale | null;
  /** "%" on a comparison, whose values are percentage changes. */
  readonly percent: string;
}

/** The plot and the left and right scales, fitted to the series shown. */
function lineAxes(input: ModelInput, visible: readonly Visible[]): LineAxes {
  const values = (right: boolean): number[] => {
    const all: number[] = [];
    for (const { series } of visible) {
      if (series.right === right) {
        // One at a time: a series of a few hundred thousand points spread as arguments overflows the stack.
        for (const y of series.y) {
          all.push(y);
        }
      }
    }
    return all;
  };
  const area = input.chart.kind === "area";
  const range: readonly [number, number] = [input.height - xAxisHeight, padOf(input)];
  const leftScale = valueScale(input, values(false), { range, zero: area });
  const hasRight = visible.some(({ series }) => series.right);
  const rightScale = hasRight ? valueScale(input, values(true), { range, zero: area }) : null;
  // The gutters fit the labels as shown, a comparison's "%" included.
  const percent = input.chart.compare ? "%" : "";
  const plot = plotFor(input, {
    left: axis("left", leftScale, { style: columnStyle(input, input.chart.y[0]), suffix: percent })
      .ticks,
    right:
      rightScale === null
        ? null
        : axis("right", rightScale, {
            style: columnStyle(input, input.chart.y_right[0]),
            suffix: percent,
          }).ticks,
  });
  const [bottom, top] = [plot.y + plot.height, plot.y];
  return {
    left: onto(leftScale, upward(bottom, top, input.chart.reverse_y)),
    percent,
    plot,
    right:
      rightScale === null
        ? null
        : onto(rightScale, upward(bottom, top, input.chart.reverse_y_right)),
  };
}

/** Each series' line, on its own axis, with an area's baseline. */
function seriesMarks(
  input: ModelInput,
  visible: readonly Visible[],
  axes: LineAxes & { readonly x: Scale },
): Mark[] {
  const { plot, left, right, x } = axes;
  const area = input.chart.kind === "area";
  return visible.flatMap(({ series, i }): Mark[] => {
    const y = series.right && right !== null ? right : left;
    const segments = segmentsOf(series.x, series.y, { x, y });
    const baseline = area
      ? Math.min(plot.y + plot.height, Math.max(plot.y, pixel(y, y.log ? y.domain[0] : 0)))
      : null;
    return segments.length === 0
      ? []
      : [
          {
            baseline,
            color: seriesColor(input, i),
            dashed: false,
            kind: "line",
            segments,
            width: lineWidth,
          },
        ];
  });
}

/** The legend of a line or area chart: each series by its label, hidden by its key. */
function lineLegend(
  input: ModelInput,
  series: readonly SeriesData[],
  shape: "line" | "rect",
): readonly LegendEntry[] {
  if (series.length < 2) {
    return [];
  }
  const names = series.map((line) => ({ key: seriesKey(input.chart, line), label: line.label }));
  return seriesEntries(input, names, shape);
}

/** The events of series shown: a hidden series' events go with it. */
function eventMarks(input: ModelInput, frame: ChartFrameData, x: Scale): readonly EventMark[] {
  const column = input.chart.y[0] ?? "";
  return frame.events
    .filter(
      (event) =>
        event.series === "" || !hidden(input, seriesLabel(frame, { column, key: event.series })),
    )
    .map((event) => ({ px: pixel(x, event.x), text: event.text, x: event.x, xText: event.xText }));
}

/** The model of a line or area chart. */
function lineModel(
  input: ModelInput,
  frame: ChartFrameData,
  content: Extract<ChartContent, { kind: "series" }>,
): ChartModel {
  const visible = content.series
    .map((series, i) => ({ i, series }))
    .filter(({ series }) => !hidden(input, series.label));
  const axes = lineAxes(input, visible);
  const { plot, left, right, percent } = axes;
  const x = linearScale([frame.xFrom, frame.xTo], [plot.x, plot.x + plot.width]);
  const shape = input.chart.kind === "area" ? "rect" : "line";
  return {
    empty: content.series.every((series) => series.x.length === 0) ? "No data in this range" : null,
    events: eventMarks(input, frame, x),
    height: input.height,
    legend: lineLegend(input, content.series, shape),
    marks: seriesMarks(input, visible, { ...axes, x }),
    plot,
    width: input.width,
    x,
    xTicks: frame.ticks.map((tick) => ({ label: tick.label, px: pixel(x, tick.x) })),
    // In compare mode the engine sends percentage changes: the axes say so.
    yAxes:
      right === null
        ? [axis("left", left, { style: columnStyle(input, input.chart.y[0]), suffix: percent })]
        : [
            axis("left", left, { style: columnStyle(input, input.chart.y[0]), suffix: percent }),
            axis("right", right, {
              style: columnStyle(input, input.chart.y_right[0]),
              suffix: percent,
            }),
          ],
    yLabels: [],
  };
}

export { lineModel };
