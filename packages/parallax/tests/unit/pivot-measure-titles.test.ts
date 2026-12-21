/* A pivot's measures as the engine heads them, and what an edit of one does to its title and its format. */

import { describe, expect, test } from "vite-plus/test";

import { measureHeader, parseLayout } from "#layout/layout.ts";
import { removeMeasure, updateMeasure, withMeasureFormat } from "#pivot/measures.ts";

const titled = parseLayout({
  dataset: "bonds",
  group_by: ["sector"],
  measures: [
    { aggregate: "sum", column: "par" },
    { aggregate: "percentile", column: "spread", percentile: 0.95 },
    { aggregate: "weighted_mean", column: "ytm", weight: "par" },
  ],
  titles: {
    "p95(spread)": "P95 Spread",
    sector: "Sector",
    "sum(par)": "Par",
    "wmean(ytm by par)": "Yield",
  },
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

describe("an edit of a titled measure", () => {
  test("removing it takes its title, and keeps the others'", () => {
    expect(removeMeasure(titled, 1).titles).toStrictEqual({
      sector: "Sector",
      "sum(par)": "Par",
      "wmean(ytm by par)": "Yield",
    });
  });

  test("removing one of two measures with the same header keeps the title the other still has", () => {
    const twice = { ...titled, measures: [...titled.measures, ...titled.measures.slice(0, 1)] };
    expect(removeMeasure(twice, 0).titles).toStrictEqual(titled.titles);
  });

  test("changing its header carries its title to the new header", () => {
    const edited = updateMeasure(titled, 1, { percentile: 0.995 });
    expect(edited.titles).toStrictEqual({
      "p99.5(spread)": "P95 Spread",
      sector: "Sector",
      "sum(par)": "Par",
      "wmean(ytm by par)": "Yield",
    });
    expect(updateMeasure(titled, 0, { show_as: "percent_of_grand_total" }).titles).toMatchObject({
      "sum(par) % of total": "Par",
    });
  });

  test("changing it to a header that has a title already drops its own", () => {
    const edited = updateMeasure(titled, 1, { aggregate: "sum", column: "par", percentile: null });
    expect(edited.titles).toStrictEqual({
      sector: "Sector",
      "sum(par)": "Par",
      "wmean(ytm by par)": "Yield",
    });
  });

  test("leaves the titles as they are when its header stays", () => {
    expect(updateMeasure(titled, 0, { unit_column: "currency" }).titles).toStrictEqual(
      titled.titles,
    );
  });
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
