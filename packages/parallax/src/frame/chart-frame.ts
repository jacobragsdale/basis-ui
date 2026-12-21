/* Chart frames: a chart the engine reduced to its plot, decoded from Arrow IPC.
 *
 * A chart frame crosses an I/O boundary, so each column is checked against the type the protocol promises before
 * drawing code reads it. Positions arrive as doubles on the axis; every value a tooltip shows arrives as the engine's
 * text. */

import { Table, tableFromIPC } from "apache-arrow";

import type { ChartFrame } from "#proto/parallax_pb.ts";

import { ChartColumns, runs } from "./chart-columns.ts";
import { decodePoints } from "./chart-points.ts";
import type {
  ChartContent,
  ChartFrameData,
  FitLineData,
  HistogramSeries,
  SeriesData,
} from "./chart-data.ts";
import { FrameError } from "./readers.ts";

/** A batch of a chart frame, which must decode synchronously. */
function columnsOf(bytes: Uint8Array, what: string): ChartColumns {
  const decoded = tableFromIPC(bytes);
  if (!(decoded instanceof Table)) {
    throw new FrameError(`A chart frame's ${what} must decode synchronously.`);
  }
  return new ChartColumns(decoded);
}

function decodeSeries(frame: ChartFrame, columns: ChartColumns): readonly SeriesData[] {
  const spans = runs(columns.counts32("series"), frame.series.length);
  const x = columns.floats("x");
  const y = columns.floats("y");
  const [xText, yText] = [columns.lazyTexts("x_text"), columns.lazyTexts("y_text")];
  const xJson = columns.lazyTexts("x_json");
  return frame.series.map((series, index) => {
    const [from, to] = spans[index] ?? [0, 0];
    const texts = { xJson: xJson(from, to), xText: xText(from, to), yText: yText(from, to) };
    return {
      column: series.column,
      key: series.key,
      label: series.label,
      right: series.right,
      x: x.subarray(from, to),
      get xJson() {
        return texts.xJson();
      },
      get xText() {
        return texts.xText();
      },
      y: y.subarray(from, to),
      get yText() {
        return texts.yText();
      },
    };
  });
}

function decodeHistogram(frame: ChartFrame, columns: ChartColumns): readonly HistogramSeries[] {
  const spans = runs(columns.counts32("series"), frame.series.length);
  const from = columns.floats("from");
  const to = columns.floats("to");
  const counts = columns.counts64("count");
  const [fromText, toText] = [columns.lazyTexts("from_text"), columns.lazyTexts("to_text")];
  return frame.series.map((series, index) => {
    const [first, end] = spans[index] ?? [0, 0];
    const texts = { from: fromText(first, end), to: toText(first, end) };
    return {
      counts: counts.slice(first, end),
      from: from.subarray(first, end),
      get fromText() {
        return texts.from();
      },
      label: series.label,
      to: to.subarray(first, end),
      get toText() {
        return texts.to();
      },
    };
  });
}

function decodeDensity(frame: ChartFrame, columns: ChartColumns): ChartContent {
  const counts = columns.counts32("count");
  if (counts.length !== frame.columns * frame.rows) {
    throw new FrameError("A density's cells do not match its size.");
  }
  return {
    columns: frame.columns,
    counts,
    kind: "density",
    rows: frame.rows,
    yFrom: frame.yFrom,
    yTo: frame.yTo,
  };
}

function decodeContent(frame: ChartFrame, columns: ChartColumns): ChartContent {
  if (columns.has("size")) {
    return {
      kind: "points",
      series: decodePoints(frame, columns),
      yFrom: frame.yFrom,
      yTo: frame.yTo,
    };
  }
  if (columns.has("y")) {
    return { kind: "series", series: decodeSeries(frame, columns) };
  }
  if (columns.has("from")) {
    return { kind: "histogram", series: decodeHistogram(frame, columns) };
  }
  return decodeDensity(frame, columns);
}

/** A scatter's fit lines, from their own batch. */
function decodeFits(frame: ChartFrame): readonly FitLineData[] {
  if (frame.fits.length === 0) {
    return [];
  }
  const columns = columnsOf(frame.fitBatch, "fit batch");
  const spans = runs(columns.counts32("series"), frame.fits.length);
  const [x, y] = [columns.floats("x"), columns.floats("y")];
  const [xText, yText] = [columns.lazyTexts("x_text"), columns.lazyTexts("y_text")];
  return frame.fits.map((fit, index) => {
    const [from, to] = spans[index] ?? [0, 0];
    const texts = { x: xText(from, to), y: yText(from, to) };
    return {
      label: fit.label,
      x: x.subarray(from, to),
      get xText() {
        return texts.x();
      },
      y: y.subarray(from, to),
      get yText() {
        return texts.y();
      },
    };
  });
}

function isRange(from: number, to: number): boolean {
  return Number.isFinite(from) && Number.isFinite(to) && to >= from;
}

/** Decodes and checks a chart frame. */
function decodeChartFrame(frame: ChartFrame): ChartFrameData {
  const columns = columnsOf(frame.batch, "batch");
  if (!isRange(frame.xFrom, frame.xTo)) {
    throw new FrameError("A chart frame's x range is not a range.");
  }
  if (!isRange(frame.extentFrom, frame.extentTo)) {
    throw new FrameError("A chart frame's x extent is not a range.");
  }
  return {
    configVersion: frame.configVersion,
    content: decodeContent(frame, columns),
    events: frame.events.map((event) => ({
      series: event.series,
      text: event.text,
      x: event.x,
      xText: event.xText,
    })),
    eventsTotal: frame.eventsTotal,
    extentFrom: frame.extentFrom,
    extentTo: frame.extentTo,
    fits: decodeFits(frame),
    loadVersion: frame.loadVersion,
    pushed: frame.pushed,
    sourceAsOfMicros: frame.sourceAsOfMicros,
    ticks: frame.ticks.map((tick) => ({ label: tick.label, x: tick.x })),
    viewId: frame.viewId,
    xFrom: frame.xFrom,
    xTo: frame.xTo,
  };
}

export { decodeChartFrame };
