/* The canvas a scroll's pixels are copied through: kept as large as the copies need, and given back once it is more
 * than twice the grid's canvas, as after a grid is maximized and restored. */

import { describe, expect, test } from "vite-plus/test";

import { scratchSize } from "#grid/paint/scroll.ts";

const copy = {
  exposed: { axis: "rows", end: 72, start: 0 },
  from: [0, 72],
  height: 600,
  to: [0, 0],
  width: 1000,
} as const;

describe(scratchSize, () => {
  test("grows to a copy, keeps its size for smaller ones, and shrinks to the canvas once twice its size", () => {
    const main = { height: 700, width: 1000 };
    expect(scratchSize({ height: 0, width: 0 }, { copy, main })).toStrictEqual({
      height: 600,
      width: 1000,
    });
    expect(scratchSize({ height: 1300, width: 1900 }, { copy, main })).toStrictEqual({
      height: 1300,
      width: 1900,
    });
    expect(scratchSize({ height: 1500, width: 3800 }, { copy, main })).toStrictEqual({
      height: 700,
      width: 1000,
    });
  });
});
