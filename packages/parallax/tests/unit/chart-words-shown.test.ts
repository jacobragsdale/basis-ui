/* What a chart's words say of what it shows: the series, slices and kinds of step shown, not those hidden; a pie's
 * share of the whole only while it is whole; a scatter's reach from its dots with values; and a refusal as itself. */

import { describe, expect, test } from "vite-plus/test";

import type { CategoryData } from "#chart/model-types.ts";
import { chartSummary, chartWords } from "#chart/summary.ts";
import type { SummaryInput } from "#chart/summary.ts";
import type { ChartFrameData } from "#frame/chart-data.ts";
import type { LayoutInput } from "#layout/layout.ts";

import { chartOf, frameOf, seriesFrame, seriesOf } from "./chart-model-inputs.ts";

/** What the words are made from: a chart, and its frame or its groups. */
function inputOf(
  chart: NonNullable<LayoutInput["chart"]>,
  data: {
    readonly frame?: ChartFrameData;
    readonly categories?: CategoryData;
    readonly refused?: string;
  },
): SummaryInput {
  return {
    categories: data.categories ?? null,
    chart: chartOf(chart),
    frame: data.frame ?? null,
    refused: data.refused ?? null,
    unplaced: 0,
    zoomed: false,
  };
}

/** Three desks' market value, and each one's share of the whole. */
const desks: CategoryData = {
  categories: ["Rates", "Credit", "FX"],
  keys: ["Rates", "Credit", "FX"],
  others: [false, false, false],
  series: [
    { label: "sum(mv)", texts: ["50", "30", "20"], total: "100", values: [50, 30, 20] },
    { label: "share", texts: ["50%", "30%", "20%"], total: "100%", values: [0.5, 0.3, 0.2] },
  ],
  share: 1,
};

/** A P&L explain: a rise, a fall and a rise, and the running total. */
const explain: CategoryData = {
  categories: ["Carry", "Curve", "Spread"],
  keys: ["Carry", "Curve", "Spread"],
  others: [false, false, false],
  series: [
    { label: "pnl", texts: ["40", "-70", "20"], total: "-10", values: [40, -70, 20] },
    { label: "run", texts: ["40", "-30", "-10"], total: "-10", values: [40, -30, -10] },
  ],
};

describe("a chart's words", () => {
  test("count the points of the series shown, not those hidden", () => {
    const frame = seriesFrame([seriesOf("ATLS", [1, 2]), seriesOf("BCN", [3, 4, 5])]);
    expect(chartSummary(inputOf({ hidden: ["BCN"], kind: "line" }, { frame }))).toBe(
      "2 points drawn",
    );
  });

  test("count a pie's slices shown, and leave out its share of the whole once a slice is hidden", () => {
    const pie = { kind: "pie", x: "desk", y: ["sum(mv)"] } satisfies LayoutInput["chart"];
    expect(chartWords(inputOf(pie, { categories: desks }))).toBe(
      "3 groups. Rates: sum(mv) 50, share 50%. Credit: sum(mv) 30, share 30%. FX: sum(mv) 20, share 20%",
    );
    expect(chartWords(inputOf({ ...pie, hidden: ["FX"] }, { categories: desks }))).toBe(
      "2 groups. Rates: sum(mv) 50. Credit: sum(mv) 30",
    );
  });

  test("leave out a waterfall's steps of a kind its legend hides", () => {
    const words = chartWords(
      inputOf({ hidden: ["Decrease"], kind: "waterfall" }, { categories: explain }),
    );
    expect([
      words.startsWith("2 groups. "),
      words.includes("Carry:"),
      words.includes("Curve:"),
      words.includes("Spread:"),
    ]).toStrictEqual([true, true, false, true]);
  });

  test("tell a waterfall's rise from its fall by its running totals, as it draws them, so a step of no height is neither", () => {
    const flat: CategoryData = {
      ...explain,
      series: [
        { label: "pnl", texts: ["40", "0.00", "20"], total: "60", values: [40, 1e-18, 20] },
        { label: "run", texts: ["40", "40", "60"], total: "60", values: [40, 40, 60] },
      ],
    };
    const words = chartWords(
      inputOf({ hidden: ["Increase"], kind: "waterfall" }, { categories: flat }),
    );
    expect(words).toBe("1 groups. Curve: pnl 0.00, run 40");
  });

  test("say why a chart refused to draw its groups, and list none of their values", () => {
    const refused =
      "A waterfall's steps don't reach its total: show every group, or keep the rest as Other";
    const input = inputOf({ kind: "waterfall" }, { categories: explain, refused });
    expect([chartSummary(input), chartWords(input)]).toStrictEqual([refused, refused]);
  });

  test("read a scatter's lowest and highest dot from those with a value, though its first has none", () => {
    const ys = [Number.NaN, 3, 1];
    const texts = ["", "3", "1"];
    const frame = frameOf({
      kind: "points",
      series: [
        {
          fitText: texts,
          idJson: ys.map(() => null),
          idText: ys.map(() => null),
          label: "spread",
          size: Float64Array.from(ys, () => Number.NaN),
          sizeText: texts,
          tooltip: [],
          x: Float64Array.from(ys, (_y, i) => i),
          xText: texts,
          y: Float64Array.from(ys),
          yText: texts,
        },
      ],
      yFrom: 1,
      yTo: 3,
    });
    expect(chartWords(inputOf({ kind: "scatter", x: "duration", y: ["spread"] }, { frame }))).toBe(
      "3 dots. spread: 3 dots, from 1 to 3",
    );
  });
});
