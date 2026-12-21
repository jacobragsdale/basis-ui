/* The flat view a pivot's drill gives: what it keeps of the pivot. */

import { expect, test } from "vite-plus/test";

import { parseLayout } from "#layout/layout.ts";
import { drillLayout } from "#pivot/drill.ts";

test("drillLayout keeps the columns' titles, and leaves out the pivot's measures, chart, detail and totals", () => {
  const pivot = parseLayout({
    chart: { kind: "bar", x: "fund", y: ["sum(spread)"] },
    dataset: "bonds",
    detail: true,
    group_by: ["sector"],
    measures: [
      { aggregate: "percentile", column: "spread", percentile: 0.95, title: "P95 Spread" },
    ],
    titles: { sector: "Sector", spread: "Spread" },
    totals: [{ aggregate: "sum", column: "spread" }],
  });
  const drilled = drillLayout(pivot, ["Banks"]);
  expect(drilled.titles).toStrictEqual({ sector: "Sector", spread: "Spread" });
  expect([drilled.measures, drilled.chart, drilled.detail, drilled.totals]).toStrictEqual([
    [],
    null,
    false,
    [],
  ]);
});
