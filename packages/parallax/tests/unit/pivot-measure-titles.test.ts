/* A pivot's measures: the headers the engine gives them, which older layouts keyed titles by, and what an edit of one
 * does to its title and its format. */

import { describe, expect, test } from "vite-plus/test";

import { parseLayout } from "#layout/layout.ts";
import { measureHeader } from "#layout/measure.ts";
import { updateMeasure, withMeasureFormat } from "#pivot/measures.ts";

const titled = parseLayout({
  dataset: "bonds",
  group_by: ["sector"],
  measures: [
    { aggregate: "sum", column: "par", title: "Par" },
    { aggregate: "percentile", column: "spread", percentile: 0.95, title: "P95 Spread", width: 90 },
  ],
  titles: { sector: "Sector" },
});

describe("a measure's header", () => {
  test.each([
    [{ aggregate: "sum", column: "par" }, "sum(par)"],
    [{ aggregate: "count_all" }, "count(*)"],
    [{ aggregate: "count", column: "par" }, "count(par)"],
    [{ aggregate: "percentile", column: "spread", percentile: 0.95 }, "p95(spread)"],
    [{ aggregate: "percentile", column: "spread", percentile: 0.995 }, "p99.5(spread)"],
    [{ aggregate: "weighted_mean", column: "ytm", weight: "par" }, "wmean(ytm by par)"],
    [{ aggregate: "distinct_count", column: "issuer" }, "distinct(issuer)"],
    [{ aggregate: "variance", column: "spread" }, "var(spread)"],
    [{ aggregate: "std_dev", column: "spread" }, "stddev(spread)"],
    [{ aggregate: "sum", column: "par", show_as: "percent_of_grand_total" }, "sum(par) % of total"],
    [{ aggregate: "sum", column: "par", show_as: "running_total" }, "sum(par) running total"],
  ] as const)("of %o is %s, as the engine names it", (written, header) => {
    const [parsed] = parseLayout({ measures: [written] }).measures;
    expect(parsed === undefined ? null : measureHeader(parsed)).toBe(header);
  });
});

test("a measure keeps its title and width when an edit changes how it is computed or shown", () => {
  const edited = updateMeasure(titled, 1, { percentile: 0.995, show_as: "running_total" });
  expect(edited.measures[1]).toMatchObject({ percentile: 0.995, title: "P95 Spread", width: 90 });
  expect(edited.titles).toStrictEqual({ sector: "Sector" });
});

describe("a measure's format", () => {
  test.each([
    ["basis points", { bps: true }],
    ["32nds", { thirty_seconds: "eighths" }],
    ["par's suffixes", { suffixes: "par" }],
  ] as const)("keeps %s, which no other part of it sets", (_style, style) => {
    const formatted = withMeasureFormat(titled, 1, style);
    expect(formatted.measures[1]?.format).toMatchObject(style);
    // Clearing another part leaves the style.
    const cleared = withMeasureFormat(withMeasureFormat(formatted, 1, { decimals: 2 }), 1, {
      decimals: null,
    });
    expect(cleared.measures[1]?.format).toMatchObject(style);
  });

  test("has none once basis points are turned off and every other part is plain", () => {
    const on = withMeasureFormat(titled, 1, { bps: true });
    expect(withMeasureFormat(on, 1, { bps: false }).measures[1]?.format).toBeNull();
  });
});
