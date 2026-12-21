/* A layout's widths as one record: each comes from, and goes back to, the place the layout keeps it. */

import { expect, test } from "vite-plus/test";

import { sortedBy, withWidth } from "#grid/changes.ts";
import { parseLayout } from "#layout/layout.ts";
import {
  measureWidthKey,
  treeWidthKey,
  widthsOf,
  withoutWidths,
  withWidths,
} from "#layout/widths.ts";

const pivot = parseLayout({
  column_widths: { [treeWidthKey]: 200, desk: 90 },
  group_by: ["desk"],
  measures: [{ aggregate: "sum", column: "par", width: 110 }, { aggregate: "count_all" }],
});

test("a pivot's widths are its columns', its group column's and its measures'", () => {
  expect(widthsOf(pivot)).toStrictEqual({ __tree: 200, [measureWidthKey(0)]: 110, desk: 90 });
});

test("a dragged width goes onto its measure, or under its column, and leaves the others", () => {
  const dragged = withWidth(pivot, measureWidthKey(1), 130.4);
  expect(dragged.measures.map(({ width }) => width)).toStrictEqual([110, 130]);
  expect(dragged.column_widths).toStrictEqual(pivot.column_widths);
  const tree = withWidth(pivot, treeWidthKey, 1);
  expect(tree.column_widths).toStrictEqual({ __tree: 40, desk: 90 });
  expect(tree.measures).toStrictEqual(pivot.measures);
  // Every width at once, as Fit all columns sets them, and a sort after it keeps them.
  const fitted = withWidths(pivot, { ...widthsOf(pivot), [measureWidthKey(1)]: 70, __tree: 210 });
  expect(widthsOf(sortedBy(fitted, 1, { additive: false, name: "" }))).toStrictEqual({
    __tree: 210,
    [measureWidthKey(0)]: 110,
    [measureWidthKey(1)]: 70,
    desk: 90,
  });
});

test("a flat view's widths are its columns'", () => {
  const flat = withWidth(parseLayout({}), "desk", 80);
  expect([flat.column_widths, flat.measures]).toStrictEqual([{ desk: 80 }, []]);
});

test("none are left in what the engine computes from", () => {
  expect(widthsOf(withoutWidths(pivot))).toStrictEqual({});
});
