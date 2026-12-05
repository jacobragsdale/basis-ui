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
