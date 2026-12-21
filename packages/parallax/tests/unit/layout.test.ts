import { describe, expect, test } from "vite-plus/test";
import { z } from "zod";

import { checkLayout, layoutSchema, layoutVersion, parseLayout } from "#layout/layout.ts";

import { layouts } from "./fixtures.ts";

describe("the layout schema", () => {
  test("reads every layout the Rust crate writes back unchanged", () => {
    expect(layouts.length).toBeGreaterThan(1);
    for (const layout of layouts) {
      expect(parseLayout(layout)).toStrictEqual(layout);
    }
  });

  test("fills in the same defaults as the Rust crate", () => {
    expect(parseLayout({})).toStrictEqual(layouts[0]);
  });

  test("refuses unknown fields, as the Rust crate does", () => {
    expect(layoutSchema.safeParse({ groupBy: ["fund"], group_by: ["fund"] }).success).toBe(false);
    expect(
      layoutSchema.safeParse({ measures: [{ aggregate: "sum", colour: "red", column: "x" }] })
        .success,
    ).toBe(false);
  });

  test("refuses values the engine would refuse", () => {
    expect(layoutSchema.safeParse({ version: 4 }).success).toBe(false);
    expect(layoutSchema.safeParse({ column_widths: { x: -1 } }).success).toBe(false);
    expect(
      layoutSchema.safeParse({ measures: [{ aggregate: "percentile", percentile: 1.5 }] }).success,
    ).toBe(false);
    expect(layoutSchema.safeParse({ formats: { x: { decimals: 31 } } }).success).toBe(false);
  });

  test("refuses a measure that reads a column and names none, in one ERROR line that ends in the fix", () => {
    // A count counts the values a column holds; the rows are count_all's, which names no column.
    const count = checkLayout({ group_by: ["desk"], measures: [{ aggregate: "count" }] });
    expect(count).toStrictEqual({
      error:
        'ERROR The layout is not valid at measures[0]: count needs a column, the one whose values it reads: name it, as { aggregate: "count", column: "market_value" }, or count the rows with { aggregate: "count_all" }',
      ok: false,
    });
    const total = checkLayout({ totals: [{ aggregate: "sum", column: null }] });
    expect(total.ok ? "" : total.error).toMatch(
      /^ERROR The layout is not valid at totals\[0\]: sum needs a column/u,
    );
    expect(checkLayout({ measures: [{ aggregate: "count_all" }] }).ok).toBe(true);
    expect(checkLayout({ measures: [{ aggregate: "count", column: "desk" }] }).ok).toBe(true);
  });

  test("brings older versions up to date, as the Rust crate does", () => {
    expect(parseLayout({ version: 0 }).version).toBe(layoutVersion);
    expect(parseLayout({ version: 1 }).version).toBe(3);
  });

  const measures = [
    { aggregate: "sum", column: "par" },
    { aggregate: "percentile", column: "spread", percentile: 0.995 },
    { aggregate: "weighted_mean", column: "ytm", weight: "par" },
    { aggregate: "count_all" },
    { aggregate: "sum", column: "par", show_as: "percent_of_grand_total" },
    { aggregate: "std_dev", column: "spread" },
  ];

  test.each([undefined, 1, 2])(
    "moves the titles and widths a version %s layout kept beside its measures onto them",
    (version) => {
      const old = parseLayout({
        column_widths: { "__measure:0": 90, "__measure:3": 70, __tree: 200, sector: 120 },
        measures,
        titles: {
          "count(*)": "Bonds",
          "p99.5(spread)": "Spread, worst",
          sector: "Sector",
          "sum(par)": "Par",
          "sum(par) % of total": "Share",
          "wmean(ytm by par)": "Yield",
        },
        ...(version === undefined ? {} : { version }),
      });
      expect(old.measures.map(({ title, width }) => [title, width])).toStrictEqual([
        ["Par", 90],
        ["Spread, worst", null],
        ["Yield", null],
        ["Bonds", 70],
        ["Share", null],
        [null, null],
      ]);
      expect(old.titles).toStrictEqual({ sector: "Sector" });
      expect(old.column_widths).toStrictEqual({ __tree: 200, sector: 120 });
      // Read again, as from storage, it stays as it is.
      expect(parseLayout(old)).toStrictEqual(old);
    },
  );

  test("leaves a current layout's titles alone, as of a column whose name reads like a measure's header", () => {
    const now = parseLayout({ measures, titles: { "sum(par)": "Par, as sent" }, version: 3 });
    expect(now.titles).toStrictEqual({ "sum(par)": "Par, as sent" });
    expect(now.measures[0]?.title).toBeNull();
  });

  test("says what is wrong in English, and leaves Zod's settings for the host alone", () => {
    const checked = checkLayout({ colour: "red", version: 1.5 });
    expect(checked.ok).toBe(false);
    // One line for every problem, each at its place.
    expect(checked.ok ? "" : checked.error).toMatch(
      /^ERROR The layout is not valid[^\n]* at version: /u,
    );
    expect(checked.ok ? "" : checked.error).toContain('Unrecognized key: "colour"');
    expect(checked.ok ? "" : checked.error).toContain(
      "Invalid input: expected int, received number",
    );
    expect(() => parseLayout({ expand_depth: -1 })).toThrow("Too small: expected number to be >=0");
    expect(z.int().safeParse(1.5).error?.issues[0]?.message).toBe(
      "Invalid input: expected int, received number",
    );
  });
});

describe("orders and the tenor axis, which roadmap step 2.8 adds", () => {
  test("read orders by name or as an object, and refuse the rest, as the Rust crate does", () => {
    const orders = {
      bucket: { by: "years" },
      rating: "rating",
      sector: { values: ["Govt", "Muni"] },
      tenor: "tenor",
      ticker: "text",
    };
    expect(parseLayout({ orders }).orders).toStrictEqual(orders);
    for (const wrong of ["alphabet", { by: 3 }, { values: "x" }, { tenor: true }]) {
      expect(checkLayout({ orders: { sector: wrong } }).ok).toBe(false);
    }
  });

  test("leave a layout that sets none of them as it was", () => {
    const layout = parseLayout({ chart: { kind: "line", x: "date", y: ["close"] } });
    expect("orders" in layout).toBe(false);
    expect(layout.chart === null ? true : "tenor_spacing" in layout.chart).toBe(false);
  });

  test("take a tenor axis spaced evenly or by length", () => {
    const { chart: curve } = parseLayout({
      chart: { axis: "tenor", kind: "line", tenor_spacing: "length", x: "tenor" },
    });
    expect([curve?.axis, curve?.tenor_spacing]).toStrictEqual(["tenor", "length"]);
    expect(checkLayout({ chart: { kind: "line", tenor_spacing: "log" } }).ok).toBe(false);
  });
});
