/* Candles standing apart are painted as a run, every wick of a colour in one stroke, and the canvas holds the very
 * pixels that painting each candle whole in turn leaves, at a Windows desktop's ratios; candles too close for that, and
 * OHLC bars, are painted one by one. */

import { describe, expect, test, vi } from "vite-plus/test";

import { paintCandle } from "#chart/paint-candles.ts";
import { paintSizes } from "#chart/paint-canvas.ts";
import type { Painting } from "#chart/paint-canvas.ts";
import { paintClipped } from "#chart/paint-marks.ts";
import type { CandleMark } from "#chart/model-types.ts";
import { defaultTheme } from "#theme/read.ts";

const theme = defaultTheme("light");
const [cssWidth, cssHeight] = [600, 300];

/** `count` candles across the canvas, rising and falling, hollow or filled, as candles or OHLC bars. */
function candles(count: number, { bars = false } = {}): CandleMark[] {
  const step = cssWidth / (count + 1);
  return Array.from({ length: count }, (_candle, i) => {
    const rose = i % 3 !== 0;
    const [open, close] = rose
      ? [200 - (i % 7) * 5, 120 + (i % 5) * 3]
      : [110 + (i % 4) * 7, 190 - (i % 6) * 4];
    return {
      bars,
      close,
      color: rose ? "#1a7f37" : "#cf222e",
      high: Math.min(open, close) - 20 - (i % 9),
      hit: { rows: [], title: "" },
      hollow: rose && i % 2 === 0,
      kind: "candle",
      low: Math.max(open, close) + 15 + (i % 8),
      open,
      width: Math.max(1, step * 0.7),
      x: step * (i + 1) + 0.3,
    };
  });
}

/** A painting on a canvas of `ratio` device pixels a CSS pixel, its strokes counted. */
function painting(ratio: number): { readonly painting: Painting; readonly strokes: () => number } {
  const canvas = document.createElement("canvas");
  [canvas.width, canvas.height] = [Math.round(cssWidth * ratio), Math.round(cssHeight * ratio)];
  const ctx = canvas.getContext("2d");
  if (ctx === null) {
    throw new Error("No canvas context.");
  }
  ctx.scale(ratio, ratio);
  ctx.fillStyle = theme.background;
  ctx.fillRect(0, 0, cssWidth, cssHeight);
  const stroke = vi.spyOn(ctx, "stroke");
  return {
    painting: { ctx, ratio, sizes: paintSizes(theme), small: theme.font, theme },
    strokes: () => stroke.mock.calls.length,
  };
}

const plot = { height: cssHeight, width: cssWidth, x: 0, y: 0 };

/** A painting's pixels. */
function pixelsOf({ ctx }: Painting): Uint8ClampedArray {
  return ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height).data;
}

/** How many bytes of the two paintings' pixels differ. */
function differing(one: Painting, other: Painting): number {
  const [first, second] = [pixelsOf(one), pixelsOf(other)];
  let count = 0;
  for (const [i, value] of first.entries()) {
    count += value === second[i] ? 0 : 1;
  }
  return count;
}

/** How many bytes differ between `marks` painted as a run and painted one by one, and the strokes the run took. */
function bothWays(marks: readonly CandleMark[], ratio: number): readonly [number, number] {
  const run = painting(ratio);
  paintClipped(run.painting, plot, marks);
  const each = painting(ratio);
  each.painting.ctx.save();
  each.painting.ctx.beginPath();
  each.painting.ctx.rect(plot.x, plot.y - 1, plot.width, plot.height + 2);
  each.painting.ctx.clip();
  for (const mark of marks) {
    paintCandle(each.painting, mark);
  }
  each.painting.ctx.restore();
  return [differing(run.painting, each.painting), run.strokes()];
}

describe("a run of candles", () => {
  test.each([1, 1.25, 1.5])(
    "standing apart paints each candle's pixels at %s, a stroke a colour",
    (ratio) => {
      const [differ, strokes] = bothWays(candles(60), ratio);
      expect(differ).toBe(0);
      expect(strokes).toBe(2);
    },
  );

  test.each([1, 1.25, 1.5])("too close, or as OHLC bars, is painted one by one at %s", (ratio) => {
    for (const marks of [candles(700), candles(40, { bars: true })]) {
      const [differ, strokes] = bothWays(marks, ratio);
      expect(differ).toBe(0);
      expect(strokes).toBe(marks.length);
    }
  });
});
