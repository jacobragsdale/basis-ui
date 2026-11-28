/* PictureWall's justified rows: every row but the last fills the width, each picture keeps its proportions, and the
 * rows and their blocks stack exactly. */

import { expect, test } from "vite-plus/test";

import { blocksOf, layoutWall } from "#components/picture-wall-layout.ts";
import type { WallTile } from "#components/picture-wall-layout.ts";

const square = (id: string): WallTile => ({ height: 1000, id, width: 1000 });
const wide = (id: string): WallTile => ({ height: 1000, id, width: 2000 });
const tall = (id: string): WallTile => ({ height: 2000, id, width: 1000 });

test("an empty wall, or one with no width yet, has no rows", () => {
  expect(layoutWall([], { gap: 8, rowHeight: 200, width: 1000 })).toEqual({ height: 0, rows: [] });
  expect(layoutWall([square("a")], { gap: 8, rowHeight: 200, width: 0 }).rows).toEqual([]);
});

test("every row but the last fills the width exactly, gaps included", () => {
  const tiles = [
    square("a"),
    wide("b"),
    tall("c"),
    square("d"),
    wide("e"),
    square("f"),
    tall("g"),
    square("h"),
  ];
  const layout = layoutWall(tiles, { gap: 8, rowHeight: 200, width: 1000 });
  for (const row of layout.rows.slice(0, -1)) {
    const used = row.tiles.reduce((sum, tile) => sum + tile.width, 0) + 8 * (row.tiles.length - 1);
    expect(used).toBe(1000);
  }
  expect(layout.rows.flatMap((row) => row.tiles.map((tile) => tile.id))).toEqual(
    tiles.map((tile) => tile.id),
  );
});

test("each picture keeps its proportions to within a pixel of rounding", () => {
  const tiles = [square("a"), wide("b"), tall("c"), square("d"), wide("e"), square("f")];
  const layout = layoutWall(tiles, { gap: 8, rowHeight: 200, width: 1000 });
  for (const row of layout.rows) {
    for (const tile of row.tiles.slice(0, -1)) {
      const source = tiles[tile.index];
      const expected = ((source?.width ?? 1) / (source?.height ?? 1)) * row.height;
      expect(Math.abs(tile.width - expected)).toBeLessThan(1);
    }
  }
});

test("rows stack down the wall, each below the last by its height and the gap", () => {
  const tiles = Array.from({ length: 20 }, (_unused, at) =>
    at % 3 === 0 ? tall(`t${String(at)}`) : square(`s${String(at)}`),
  );
  const layout = layoutWall(tiles, { gap: 10, rowHeight: 180, width: 900 });
  let top = 0;
  for (const row of layout.rows) {
    expect(row.top).toBe(top);
    top += row.height + 10;
  }
  expect(layout.height).toBe(top - 10);
});

test("the last row keeps the target height rather than stretching a few pictures across the wall", () => {
  const layout = layoutWall([square("a")], { gap: 8, rowHeight: 200, width: 1000 });
  expect(layout.rows).toEqual([
    { height: 200, tiles: [{ id: "a", index: 0, left: 0, width: 200 }], top: 0 },
  ]);
});

test("a panorama wider than the wall sits alone in a row, scaled to fit", () => {
  const layout = layoutWall([{ height: 100, id: "p", width: 1000 }], {
    gap: 8,
    rowHeight: 200,
    width: 500,
  });
  expect(layout.rows[0]?.height).toBe(50);
  expect(layout.rows[0]?.tiles[0]?.width).toBeLessThanOrEqual(500);
});

test("a picture with no size is laid out as a square", () => {
  const layout = layoutWall([{ height: 0, id: "x", width: 0 }], {
    gap: 8,
    rowHeight: 200,
    width: 1000,
  });
  expect(layout.rows[0]?.tiles[0]?.width).toBe(200);
});

test("each tile starts where the one before it ends, plus the gap", () => {
  const layout = layoutWall([square("a"), wide("b"), tall("c"), square("d")], {
    gap: 8,
    rowHeight: 200,
    width: 1000,
  });
  for (const row of layout.rows) {
    let left = 0;
    for (const tile of row.tiles) {
      expect(tile.left).toBe(left);
      left += tile.width + 8;
    }
  }
});

test("blocks group the rows and span them exactly", () => {
  const tiles = Array.from({ length: 40 }, (_unused, at) => square(String(at)));
  const layout = layoutWall(tiles, { gap: 8, rowHeight: 200, width: 1000 });
  const blocks = blocksOf(layout, 3);
  expect(blocks.flatMap((block) => block.rows)).toEqual(layout.rows);
  for (const block of blocks) {
    const last = block.rows.at(-1);
    expect(block.top + block.height).toBe((last?.top ?? 0) + (last?.height ?? 0));
  }
});
