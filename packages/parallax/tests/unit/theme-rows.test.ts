/* A grid in each of `@basis/ui`'s themes scrolls by copying its canvas at the scalings Windows offers the firm's
 * desktops: its row, the theme's medium control height, is whole device pixels at each, so a scroll by rows moves
 * pixels rather than painting every row again. `@basis/ui`'s `checkTheme` refuses a theme whose row is not. */

import { themes } from "@basis/ui/theming";
import { describe, expect, test } from "vite-plus/test";

import { scrollCopy } from "#grid/paint/scroll.ts";
import type { Board } from "#grid/paint/scroll.ts";

/** Windows' display scalings: 100 %, 125 %, 150 % and 175 %. */
const scalings = [1, 1.25, 1.5, 1.75] as const;

/** Thirty rows of `rowPx` under a header of `headerPx`, at `ratio`, in device pixels. */
function boardOf(rowPx: number, headerPx: number, ratio: number): Board {
  const bodyTop = Math.round(headerPx * ratio);
  const bodyBottom = bodyTop + Math.round(30 * rowPx * ratio);
  return {
    bodyBottom,
    bodyTop,
    edges: [],
    frozen: 0,
    height: bodyBottom,
    pinnedEdge: false,
    ratio,
    rowPx,
    width: Math.round(800 * ratio),
  };
}

const grids = themes.flatMap((theme) =>
  (["compact", "comfortable"] as const).flatMap((density) =>
    scalings.map((ratio) => ({
      density,
      header: theme.controls[density].lg.height,
      name: theme.name,
      ratio,
      row: theme.controls[density].md.height,
    })),
  ),
);

describe("a grid in @basis/ui's themes", () => {
  test.each(grids)(
    "copies its rows on a scroll in the $name theme's $density density at $ratio",
    ({ header, ratio, row }) => {
      expect(Number.isInteger(row * ratio)).toBe(true);
      const copy = scrollCopy(
        { first: 0, scrollLeft: 0 },
        { first: 3, scrollLeft: 0 },
        boardOf(row, header, ratio),
      );
      expect(copy).toMatchObject({ exposed: { axis: "rows" } });
    },
  );

  test("paints every row again where a row is not whole device pixels, as a 26-pixel row at 125 %", () => {
    expect(
      scrollCopy({ first: 0, scrollLeft: 0 }, { first: 3, scrollLeft: 0 }, boardOf(26, 28, 1.25)),
    ).toBe("paint");
  });
});
