/* Charts over values at the edges of what a double holds: a waterfall whose steps reach its total but for rounding, a
 * pane's line through an infinite value, and a pie whose slices sum past the largest double. */

import { describe, expect, test } from "vite-plus/test";

import type { CategoryData } from "#chart/model-types.ts";
import { segmentsOf } from "#chart/panes.ts";
import { linearScale } from "#chart/scale.ts";

import { marksOf, modelOf } from "./chart-model-inputs.ts";

/** One series of groups `values`, written as they are, totalled `total`, and its running total when `runs`. */
function groupsOf(values: readonly number[], { total = 0, runs = false } = {}): CategoryData {
  const categories = values.map((_value, i) => `G${String(i)}`);
  const series = (label: string, of: readonly number[]): CategoryData["series"][number] => ({
    label,
    texts: of.map(String),
    total: String(total),
    totalValue: total,
    values: of,
  });
  let level = 0;
  const running = values.map((value) => {
    level += value;
    return level;
  });
  return {
    categories,
    keys: categories,
    others: values.map(() => false),
    series: runs ? [series("pnl", values), series("run", running)] : [series("mv", values)],
  };
}

describe("charts at a double's edges", () => {
  test("draw a waterfall whose steps reach its total but for the last digit of a sum", () => {
    // 0.1 + 0.2 is 0.30000000000000004 in a double, though the total is 0.3.
    const model = modelOf(
      { kind: "waterfall" },
      { categories: groupsOf([0.1, 0.2], { runs: true, total: 0.3 }) },
    );
    expect(model.empty).toBeNull();
  });

  test("still refuse a waterfall whose steps miss its total", () => {
    const model = modelOf(
      { kind: "waterfall" },
      { categories: groupsOf([0.1, 0.2], { runs: true, total: 0.31 }) },
    );
    expect(model.empty).toMatch(/^A waterfall's steps don't reach its total/u);
  });

  test("break a pane's line at a value no scale can place, as at a gap", () => {
    const scale = linearScale([0, 10], [0, 100]);
    const ys = Float64Array.from([1, Number.POSITIVE_INFINITY, 2, 3]);
    const segments = segmentsOf(Float64Array.from([0, 1, 2, 3]), ys, { x: scale, y: scale });
    expect(segments.map((segment) => segment.length)).toStrictEqual([2, 4]);
  });

  test("give each of a pie's slices its share, though their sum is past the largest double", () => {
    const pie = modelOf({ kind: "pie" }, { categories: groupsOf([1.5e308, 1.5e308]) });
    const turns = marksOf(pie.marks, "slice").map(
      (slice) => (slice.end - slice.start) / (2 * Math.PI),
    );
    expect(turns).toStrictEqual([0.5, 0.5]);
  });
});
