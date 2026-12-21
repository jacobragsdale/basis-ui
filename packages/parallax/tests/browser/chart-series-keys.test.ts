import { describe, expect, test } from "vite-plus/test";

import { chartModel } from "#chart/model.ts";
import type { ChartModel, LegendEntry } from "#chart/model-types.ts";
import { seriesKey, toggledHidden } from "#chart/series-keys.ts";
import type { ChartFrameData, SeriesData } from "#frame/chart-data.ts";
import type { LayoutChart } from "#layout/chart.ts";
import { parseLayout } from "#layout/layout.ts";
import type { LayoutInput } from "#layout/layout.ts";
import { plainChartColors } from "#theme/tokens.ts";

import { reduced } from "./engine-frames.tsx";
import { plot } from "./ticker-data.ts";

/** A line of each ticker's close, with its events. */
const closes = {
  events: "event",
  kind: "line",
  series: "ticker",
  x: "date",
  y: ["close"],
} satisfies NonNullable<LayoutInput["chart"]>;
/** Each ticker's close and open, titled. */
const titled = {
  chart: { ...closes, y: ["close", "open"] },
  titles: { close: "Close", open: "Open" },
} satisfies LayoutInput;
const characterWidth = 6;

/** A layout's chart, its defaults filled in, hiding `hidden`. */
function chartOf(layout: LayoutInput, hidden: readonly string[] = []): LayoutChart {
  const { chart } = parseLayout(layout);
  if (chart === null) {
    throw new Error("The layout has no chart.");
  }
  return { ...chart, hidden: [...hidden] };
}

/** The draw model of `chart` over the engine's `frame`, at the size it was reduced to. */
function modelOf(chart: LayoutChart, frame: ChartFrameData): ChartModel {
  return chartModel({
    categories: null,
    chart,
    colors: plainChartColors,
    frame,
    height: plot.height,
    measure: (text) => text.length * characterWidth,
    muted: "#999999",
    width: plot.width,
  });
}

/** Every line series of the frame. */
function allSeries(frame: ChartFrameData): readonly SeriesData[] {
  return frame.content.kind === "series" ? frame.content.series : [];
}

/** The legend entry labelled `label`. */
function entryOf(model: ChartModel, label: string): LegendEntry {
  const entry = model.legend.find((shown) => shown.label === label);
  if (entry === undefined) {
    throw new Error(`The legend has no ${label}.`);
  }
  return entry;
}

/** How many lines a model draws. */
function linesOf(model: ChartModel): number {
  return model.marks.filter((mark) => mark.kind === "line").length;
}

describe("a chart's series, as the engine names them", () => {
  test("of one column are labelled and keyed by the series' value", async () => {
    const { frame } = await reduced({ chart: closes });
    const chart = chartOf({ chart: closes });
    const series = allSeries(frame);
    expect(series.map((line) => [line.label, line.key])).toStrictEqual([
      ["ATLS", "ATLS"],
      ["BCN", "BCN"],
    ]);
    expect(series.map((line) => seriesKey(chart, line))).toStrictEqual(["ATLS", "BCN"]);
  });

  test("hide a series' events with it, by its key", async () => {
    const layout = { chart: closes } satisfies LayoutInput;
    const { frame } = await reduced(layout);
    const chart = chartOf(layout, ["BCN"]);
    const model = modelOf(chart, frame);
    // ATLS's close is drawn; BCN's, near 300, neither draws nor stretches the scale.
    expect(linesOf(model)).toBe(1);
    expect(model.yAxes[0]?.scale.domain[1]).toBeLessThan(200);
    expect(model.events.map((event) => event.text)).toStrictEqual(["ATLS: ATLS dividend"]);
    expect(entryOf(model, "BCN")).toMatchObject({ hidden: true, key: "BCN" });
  });

  test("of several columns are keyed by column and value, whatever their titles", async () => {
    const { frame } = await reduced(titled);
    const chart = chartOf(titled);
    const series = allSeries(frame);
    expect(series.map((line) => [line.label, seriesKey(chart, line)])).toStrictEqual([
      ["Close ATLS", "close ATLS"],
      ["Open ATLS", "open ATLS"],
      ["Close BCN", "close BCN"],
      ["Open BCN", "open BCN"],
    ]);
  });

  test("stay hidden where a layout saved them by their legend labels, and are hidden again by key", async () => {
    const { frame } = await reduced(titled);
    const model = modelOf(chartOf(titled, ["Close BCN"]), frame);
    const entry = entryOf(model, "Close BCN");
    expect(entry).toMatchObject({ hidden: true, key: "close BCN" });
    expect(linesOf(model)).toBe(3);
    // Shown again, the label goes; hidden again, the key is held.
    expect(toggledHidden(["Close BCN"], entry)).toStrictEqual([]);
    expect(toggledHidden([], entry)).toStrictEqual(["close BCN"]);
  });
});
