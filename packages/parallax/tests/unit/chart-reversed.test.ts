import { describe, expect, test } from "vite-plus/test";

import type { ChartModel, Scale } from "#chart/model-types.ts";
import { brushFilters, zoomRange } from "#chart/range.ts";
import type { ChartContent } from "#frame/chart-data.ts";
import type { LayoutChart } from "#layout/chart.ts";
import { plainChartColors } from "#theme/tokens.ts";

import { chartOf, frameOf, modelOf, pointsOf } from "./chart-pointer-inputs.ts";

const colors = plainChartColors;

function leftOf(model: ChartModel): Scale {
  const scale = model.yAxes[0]?.scale;
  if (scale === undefined) {
    throw new Error("no left axis");
  }
  return scale;
}

const yields: ChartContent = {
  kind: "series",
  series: [
    pointsOf("yield", [
      [0, 4.1],
      [1, 4.3],
      [2, 4.2],
      [3, 4.6],
      [4, 4.4],
    ]),
    {
      ...pointsOf("spread", [
        [0, 1.2],
        [4, 1.5],
      ]),
      column: "spread",
      right: true,
    },
  ],
};
const frame = frameOf(yields, { xTo: 4 });

function yieldChart(reversed: Partial<LayoutChart> = {}): ChartModel {
  return modelOf(
    chartOf({ kind: "line", x: "date", y: ["yield"], y_right: ["spread"], ...reversed }),
    { frame },
  );
}

describe("a reversed value axis", () => {
  test("puts the highest yield at the bottom and the lowest at the top, its ticks with them", () => {
    const [upright, reversed] = [yieldChart(), yieldChart({ reverse_y: true })];
    const { plot } = reversed;
    expect(leftOf(upright).map(4.6) < leftOf(upright).map(4.1)).toBe(true);
    expect(leftOf(reversed).map(4.6) > leftOf(reversed).map(4.1)).toBe(true);
    const ticks = reversed.yAxes[0]?.ticks ?? [];
    expect(ticks.length > 1).toBe(true);
    const values = ticks.toSorted((one, other) => one.px - other.px).map((tick) => tick.value);
    expect(values).toStrictEqual(values.toSorted((one, other) => one - other));
    const [lowest] = leftOf(reversed).domain;
    expect(leftOf(reversed).invert(plot.y)).toBeCloseTo(lowest);
  });

  test("turns the right axis on its own", () => {
    const right = yieldChart({ reverse_y_right: true });
    const [left, spread] = [leftOf(right), right.yAxes[1]?.scale];
    expect(left.map(4.6) < left.map(4.1)).toBe(true);
    expect((spread?.map(1.5) ?? 0) > (spread?.map(1.2) ?? 0)).toBe(true);
  });

  test("keeps the x scale, so zooming and brushing select the same days", () => {
    const [upright, reversed] = [yieldChart(), yieldChart({ reverse_y: true })];
    expect(reversed.x?.domain).toStrictEqual(upright.x?.domain);
    expect(reversed.x?.range).toStrictEqual(upright.x?.range);
    expect(zoomRange([0, 4], { anchor: 1, factor: 0.5, full: [0, 4] })).toStrictEqual([0.5, 2.5]);
    const brushed = brushFilters(frame, { column: "date", hidden: [], range: [0.5, 3.5] });
    expect(brushed?.range).toStrictEqual([1, 3]);
  });
});

describe("the rising colour", () => {
  test("swaps a waterfall's increases and decreases", () => {
    const steps = {
      categories: ["Carry", "Curve"],
      keys: ["Carry", "Curve"],
      others: [false, false],
      series: [
        { label: "pnl", texts: ["4", "-7"], total: "-3", totalValue: -3, values: [4, -7] },
        { label: "run", texts: ["4", "-3"], total: "-3", totalValue: -3, values: [4, -3] },
      ],
    };
    const legend = (rising?: "gain" | "loss"): readonly string[] =>
      modelOf(chartOf({ kind: "waterfall", ...(rising === undefined ? {} : { rising }) }), {
        categories: steps,
      }).legend.map((entry) => entry.color);
    expect(legend().slice(0, 2)).toStrictEqual([colors.up, colors.down]);
    expect(legend("loss").slice(0, 2)).toStrictEqual([colors.down, colors.up]);
  });
});
