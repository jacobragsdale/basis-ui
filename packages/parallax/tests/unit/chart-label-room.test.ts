/* The room a bar chart and a waterfall leave past their bars for their labels: once, and never so much that a short
 * plot's bars have no length left to show. */

import { describe, expect, test } from "vite-plus/test";

import type { CategoryData, ChartModel } from "#chart/model-types.ts";

import { marksOf, modelOf } from "./chart-model-inputs.ts";

/** Two groups, A at 40 and B at 60, and their running total, which reaches 100. */
const groups: CategoryData = {
  categories: ["A", "B"],
  keys: ["A", "B"],
  others: [false, false],
  series: [
    { label: "v", texts: ["40", "60"], total: "100", totalValue: 100, values: [40, 60] },
    {
      label: "v running total",
      texts: ["40", "100"],
      total: "100",
      totalValue: 100,
      values: [40, 100],
    },
  ],
};

/** The share of the plot's height its tallest bar takes. */
function tallestShare(model: ChartModel): number {
  const heights = marksOf(model.marks, "rect").map(({ rect }) => rect.height);
  return Math.max(...heights) / model.plot.height;
}

describe("the room for a bar's label", () => {
  test("leaves a short bar chart's bars their length, rather than stretching its scale tenfold", () => {
    const bars = { ...groups, series: groups.series.slice(0, 1) };
    const model = modelOf(
      { kind: "bar", x: "group", y: ["v"] },
      { categories: bars },
      { height: 40 },
    );
    expect(tallestShare(model)).toBeGreaterThanOrEqual(0.5);
  });

  test.each([100, 180, 300])(
    "is left once past a waterfall's bars %i pixels tall, not again by the bar chart's plot",
    (height) => {
      const model = modelOf({ kind: "waterfall" }, { categories: groups }, { height });
      // Twice the room, the total took half the plot or less at 180 pixels, and a quarter at 100.
      expect(tallestShare(model)).toBeGreaterThanOrEqual(height < 150 ? 0.5 : 0.6);
    },
  );
});
