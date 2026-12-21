/* What a draw of the grid's canvas compares with the draw before, part by part rather than as JSON, and what it
 * remembers of each cell it drew, by row and column. */

import { describe, expect, test } from "vite-plus/test";

import { CellMap } from "#grid/paint/cell-map.ts";
import { rowsToRedraw, sameParts, shapeOf } from "#grid/paint/redraw.ts";
import { parseLayout } from "#layout/layout.ts";

const geometry = { contentWidth: 640, selectPx: 0, treePx: 0 };
const at = { height: 300, width: 600 };

describe(shapeOf, () => {
  test("is the same for a layout taken again with the same values, and differs when a width or the size changes", () => {
    const layout = parseLayout({ column_widths: { amount: 90 } });
    const scene = { frame: null, geometry, layout, rowSelection: null };
    const shape = shapeOf(scene, at, 1);
    const again = { ...scene, layout: parseLayout({ column_widths: { amount: 90 } }) };
    const wider = { ...scene, layout: parseLayout({ column_widths: { amount: 120 } }) };
    expect(sameParts(shape, shapeOf(again, at, 1))).toBe(true);
    expect(sameParts(shape, shapeOf(wider, at, 1))).toBe(false);
    expect(sameParts(shape, shapeOf(scene, at, 1.25))).toBe(false);
    expect(sameParts(shape, shapeOf(scene, { ...at, height: 301 }, 1))).toBe(false);
    expect(sameParts(null, shape)).toBe(false);
  });
});

describe(rowsToRedraw, () => {
  test("finds nothing moved for a selection given again as new objects of the same cells", () => {
    const range = { bottom: 4, left: 0, right: 2, top: 2 };
    const was = { focus: { column: 0, row: 2 }, hover: null, range };
    const now = { focus: { column: 0, row: 2 }, hover: null, range: { ...range } };
    const rows = { count: 10, first: 0, sameFrame: true };
    expect(rowsToRedraw(now, was, rows)).toStrictEqual({ stale: new Set(), touched: new Set() });
    const moved = rowsToRedraw({ ...now, focus: { column: 1, row: 2 } }, was, rows);
    expect([...moved.stale]).toStrictEqual([2]);
  });
});

describe(CellMap, () => {
  test("keeps values by row and column, and forgets a row's, or those out of view, at once", () => {
    const cells = new CellMap<string>();
    for (const [row, column] of [
      [5, -2],
      [5, -1],
      [5, 0],
      [6, 3],
      [7, 0],
      [40, 0],
    ] as const) {
      cells.set(row, column, `${String(row)}/${String(column)}`);
    }
    expect([cells.get(5, -1), cells.get(5, 1), cells.get(8, 0)]).toStrictEqual([
      "5/-1",
      undefined,
      undefined,
    ]);
    cells.deleteRow(7);
    cells.delete(5, -2);
    cells.keepOnly({ columns: new Set([-2, -1, 0, 1, 2]), count: 10, first: 0 });
    expect(cells.cells()).toStrictEqual([
      [5, -1],
      [5, 0],
    ]);
  });
});
