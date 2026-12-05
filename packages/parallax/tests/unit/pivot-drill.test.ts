/* The flat view a pivot's drill gives: what it keeps of the pivot's titles. */

import { expect, test } from "vite-plus/test";

import { parseLayout } from "#layout/layout.ts";
import { drillLayout } from "#pivot/drill.ts";

test("drillLayout keeps the titles of columns and leaves out those of the pivot's measures, which a flat view has no column for", () => {
  const titled = parseLayout({
    dataset: "positions",
    group_by: ["fund", "strategy"],
    measures: [
      { aggregate: "sum", column: "market_value_usd" },
      { aggregate: "weighted_mean", column: "ytm", weight: "market_value_usd" },
      { aggregate: "count_all" },
      { aggregate: "sum", column: "market_value_usd", show_as: "percent_of_grand_total" },
    ],
    titles: {
      "count(*)": "Positions",
      fund: "Fund",
      "sum(market_value_usd)": "Market value",
      "sum(market_value_usd) % of total": "Share",
      "sum(other)": "Kept, since no measure of the pivot is named so",
      "wmean(ytm by market_value_usd)": "Yield",
    },
  });
  expect(drillLayout(titled, ["Atlas"]).titles).toStrictEqual({
    fund: "Fund",
    "sum(other)": "Kept, since no measure of the pivot is named so",
  });
});

test("drillLayout leaves out the titles of percentile measures, and the pivot's chart, detail and totals", () => {
  const titled = parseLayout({
    chart: { kind: "bar", x: "fund", y: ["sum(spread)"] },
    dataset: "bonds",
    detail: true,
    group_by: ["sector"],
    measures: [
      { aggregate: "percentile", column: "spread", percentile: 0.95 },
      { aggregate: "percentile", column: "spread", percentile: 0.995 },
      { aggregate: "std_dev", column: "spread" },
    ],
    titles: {
      "p95(spread)": "P95 Spread",
      "p99.5(spread)": "P99.5",
      sector: "Sector",
      "stddev(spread)": "Spread deviation",
    },
    totals: [{ aggregate: "sum", column: "spread" }],
  });
  const drilled = drillLayout(titled, ["Banks"]);
  expect(drilled.titles).toStrictEqual({ sector: "Sector" });
  expect([drilled.chart, drilled.detail, drilled.totals]).toStrictEqual([null, false, []]);
});
