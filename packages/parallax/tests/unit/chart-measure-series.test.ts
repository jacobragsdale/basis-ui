/* The series a measurement on a line chart measures: one the plot draws, never one of a pane under it, whose values
 * are on a scale of their own. */

import { describe, expect, test } from "vite-plus/test";

import { seriesAt } from "#chart/snap.ts";
import type { SeriesData } from "#frame/chart-data.ts";

import { chartOf, frameOf, modelOf, pointsOf } from "./chart-pointer-inputs.ts";

const change: SeriesData = {
  ...pointsOf("change", [
    [0, 0.02],
    [4, -0.01],
  ]),
  column: "change",
};
const yields = pointsOf("yield", [
  [0, 4.1],
  [4, 4.6],
]);

/** A yield's line chart with its change in a pane under it, and the series a measurement at the plot's middle takes
 * at `depth` pixels below the plot's foot. */
function measuredBelow(series: readonly SeriesData[], depth = 0): string | null {
  const frame = frameOf({ kind: "series", series }, { xTo: 4 });
  const model = modelOf(
    chartOf({ kind: "line", panes: [{ columns: ["change"] }], x: "date", y: ["yield"] }),
    { frame },
  );
  const point = {
    x: model.plot.x + model.plot.width / 2,
    y: model.plot.y + model.plot.height + depth,
  };
  return seriesAt(frame, model, { point })?.label ?? null;
}

describe("the series a measurement measures", () => {
  test("is none to choose where the plot draws one series and a pane another", () => {
    expect(measuredBelow([yields, change])).toBeNull();
  });

  test("is the plot's nearest, never a pane's, though the pane's values on the plot's scale are nearer", () => {
    const spread = {
      ...pointsOf("spread", [
        [0, 4],
        [4, 4.05],
      ]),
      column: "spread",
    };
    // Far under the plot, where the change's values would be on the yield's scale.
    expect(measuredBelow([yields, spread, change], 100_000)).toBe("spread");
  });
});
