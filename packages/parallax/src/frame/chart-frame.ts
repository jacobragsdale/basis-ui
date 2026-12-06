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
  CandleData,
  ChartContent,
  ChartFrameData,
  FitLineData,
  HistogramSeries,
  IndicatorLineData,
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

function decodeCandles(frame: ChartFrame, columns: ChartColumns): CandleData {
  const [closeText, highText] = [columns.texts("close_text"), columns.texts("high_text")];
  const [lowText, openText] = [columns.texts("low_text"), columns.texts("open_text")];
  const [endJson, xJson, xText] = [
    columns.texts("end_json"),
    columns.texts("x_json"),
    columns.texts("x_text"),
  ];
  const volumeText = columns.has("volume_text") ? columns.texts("volume_text") : null;
  return {
    close: columns.floats("close"),
    get closeText() {
      return closeText();
    },
    get endJson() {
      return endJson();
    },
    from: columns.floats("from"),
    high: columns.floats("high"),
    get highText() {
      return highText();
    },
    interval: frame.interval,
    low: columns.floats("low"),
    get lowText() {
      return lowText();
    },
    open: columns.floats("open"),
    get openText() {
      return openText();
    },
    to: columns.floats("to"),
    volume: columns.has("volume") ? columns.floats("volume") : null,
    get volumeText() {
      return volumeText?.() ?? null;
    },
    get xJson() {
      return xJson();
    },
    get xText() {
      return xText();
    },
  };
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
  if (columns.has("open")) {
    return { candles: decodeCandles(frame, columns), kind: "candles" };
  }
  if (columns.has("from")) {
    return { kind: "histogram", series: decodeHistogram(frame, columns) };
  }
  return decodeDensity(frame, columns);
}

/** A frame's indicator lines, from their own batch. */
function decodeIndicators(frame: ChartFrame): readonly IndicatorLineData[] {
  if (frame.indicatorLines.length === 0) {
    return [];
  }
  const columns = columnsOf(frame.indicatorBatch, "indicator batch");
  const spans = runs(columns.counts32("line"), frame.indicatorLines.length);
  const x = columns.floats("x");
  const y = columns.floats("y");
  const [xText, yText] = [columns.lazyTexts("x_text"), columns.lazyTexts("y_text")];
  return frame.indicatorLines.map((line, index) => {
    const [from, to] = spans[index] ?? [0, 0];
    const texts = { x: xText(from, to), y: yText(from, to) };
    return {
      indicator: line.indicator,
      line: line.line,
      series: line.series,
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

/** A JSON value's text as JavaScript writes it, so that `2.0` and `2` are one key; null for text that is not JSON. */
function canonicalJson(text: string): string | null {
  try {
    return JSON.stringify(JSON.parse(text));
  } catch {
    return null;
  }
}

function isRange(from: number, to: number): boolean {
  return Number.isFinite(from) && Number.isFinite(to) && to >= from;
}

/** Where each value the layout's drawings are anchored to sits on the axis, by the value's canonical JSON. */
function anchorsOf(frame: ChartFrame): ReadonlyMap<string, number> {
  return new Map(
    frame.anchors.flatMap((anchor): [string, number][] => {
      const key = canonicalJson(anchor.xJson);
      return key === null ? [] : [[key, anchor.position]];
    }),
  );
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
    anchors: anchorsOf(frame),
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
    indicators: decodeIndicators(frame),
    loadVersion: frame.loadVersion,
    pushed: frame.pushed,
    sourceAsOfMicros: frame.sourceAsOfMicros,
    ticks: frame.ticks.map((tick) => ({ label: tick.label, x: tick.x })),
    viewId: frame.viewId,
    xFrom: frame.xFrom,
    xTo: frame.xTo,
  };
}

export { canonicalJson, decodeChartFrame };
