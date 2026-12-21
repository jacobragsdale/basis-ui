/* A pivot whose measures have titles, against the engine: the titles name the headers the engine gives its measures,
 * a drill into a value opens with none of them, and every edit of a titled measure, or that takes it away, opens. */

import type { ReactNode } from "react";
import { describe, expect, test } from "vite-plus/test";
import { render } from "vitest-browser-react";

import { engineLayout } from "#chart/engine-layout.ts";
import { withGroupedBy, withoutArrangement } from "#grid/edit.ts";
import { parseLayout } from "#layout/layout.ts";
import type { LayoutInput } from "#layout/layout.ts";
import { drillLayout } from "#pivot/drill.ts";
import { withoutField } from "#pivot/edit.ts";
import { moveMeasure, removeMeasure, updateMeasure } from "#pivot/measures.ts";
import { ParallaxProvider } from "#react/provider.tsx";

import { startWorker } from "./data.ts";
import { Pivot } from "./pivot.tsx";

const titled = parseLayout({
  group_by: ["fund"],
  measures: [
    { aggregate: "percentile", column: "market_value", percentile: 0.95 },
    { aggregate: "percentile", column: "market_value", percentile: 0.995 },
    { aggregate: "weighted_mean", column: "market_value", weight: "market_value" },
    { aggregate: "count_all" },
  ],
  titles: {
    "count(*)": "Positions",
    fund: "Fund",
    "p95(market_value)": "P95 Market value",
    "p99.5(market_value)": "P99.5",
    "wmean(market_value by market_value)": "Weighted",
  },
});

/** A page with a pivot of `layout`. */
function pivotOf(layout: LayoutInput): ReactNode {
  return (
    <ParallaxProvider worker={startWorker}>
      <Pivot layout={layout} />
    </ParallaxProvider>
  );
}

describe("a pivot with titled measures", () => {
  test.each([
    ["as titled", titled],
    ["drilled into a fund", drillLayout(titled, ["Atlas"])],
    ["with a titled percentile removed", removeMeasure(titled, 1)],
    ["with a titled percentile changed", updateMeasure(titled, 0, { percentile: 0.5 })],
    [
      "with a titled count changed",
      updateMeasure(titled, 3, { aggregate: "sum", column: "market_value" }),
    ],
    [
      "with a titled measure shown as a share",
      updateMeasure(titled, 3, { show_as: "percent_of_grand_total" }),
    ],
    ["with a titled measure's field unticked", withoutField(titled, "market_value")],
    ["cleared", withoutArrangement(titled)],
    ["cleared, from a pivot with its rows", withoutArrangement(withGroupedBy(titled, "fund"))],
    ["grouped with its rows", withGroupedBy(titled, "desk")],
    [
      "drawn as a waterfall, which draws the first measure alone",
      engineLayout(parseLayout({ ...moveMeasure(titled, 3, -3), chart: { kind: "waterfall" } })),
    ],
  ])("opens %s", async (_name, layout) => {
    const screen = await render(pivotOf(layout));
    await expect.element(screen.getByLabelText("view")).toHaveTextContent("open");
    await expect.element(screen.getByLabelText("view error")).toHaveTextContent("");
  });
});
