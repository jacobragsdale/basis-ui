/* Hit testing through the index of a model's marks reads the very mark, and the very dot, that a walk over every mark
 * read before it: of thousands of heatmap cells, hundreds of candles, slices, and thousands of scatter dots, at
 * random places on and off them, the nearest on ties included. */

import { describe, expect, test } from "vite-plus/test";

import { markAt } from "#chart/marks-at.ts";
import type { DotsMark } from "#chart/model-dots.ts";
import type { CandleMark, CellMark, ChartModel, Mark, SliceMark } from "#chart/model-types.ts";

import { chartOf, frameOf, modelOf, tenCandles } from "./chart-pointer-inputs.ts";

const slack = 4;

/** A source of numbers that is the same on every run. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
}

function hitOf(title: string): { readonly title: string; readonly rows: readonly never[] } {
  return { rows: [], title };
}

/** A heatmap of `columns` by `rows` cells across 800 by 500 pixels, some without a reading, as a density's. */
function cells(columns: number, rows: number): CellMark[] {
  const [width, height] = [800 / columns, 500 / rows];
  return Array.from({ length: columns * rows }, (_cell, index) => ({
    color: "#000",
    hit: index % 7 === 0 ? null : hitOf(`cell ${String(index)}`),
    kind: "cell",
    rect: { height, width, x: (index % columns) * width, y: Math.floor(index / columns) * height },
  }));
}

/** Candles every `step` pixels, some as wide as the room between them, so that hit areas meet and tie. */
function candles(count: number, step: number): CandleMark[] {
  return Array.from({ length: count }, (_candle, index) => ({
    bars: false,
    close: 200,
    color: "#000",
    high: 100,
    hit: hitOf(`candle ${String(index)}`),
    hollow: false,
    kind: "candle",
    low: 300,
    open: 250,
    width: index % 3 === 0 ? step : step / 2,
    x: 10 + index * step,
  }));
}

/** Two slices of a pie at the middle. */
const slices: SliceMark[] = [0, 1].map((index) => ({
  category: index,
  color: "#000",
  cx: 400,
  cy: 250,
  dim: false,
  end: Math.PI * (index + 1),
  hit: hitOf(`slice ${String(index)}`),
  inner: 0,
  kind: "slice",
  outer: 60,
  start: Math.PI * index,
}));

/** A scatter series of `count` dots, some on the same place, so that a later one wins the tie. */
function dots(count: number, random: () => number, series: number): DotsMark {
  const x = Float64Array.from({ length: count }, (_dot, index) =>
    index % 50 === 1 ? 400 : Math.round(random() * 800),
  );
  const y = Float64Array.from({ length: count }, (_dot, index) =>
    index % 50 === 1 ? 250 : Math.round(random() * 500),
  );
  const ids = Array.from(x, (_dot, index) => `dot ${String(series)}.${String(index)}`);
  const none = Array.from(x, () => null);
  return {
    color: "#000",
    columns: { fit: null, size: null, tooltip: [], x: "x", y: "y" },
    dim: false,
    kind: "dots",
    points: {
      fitText: none,
      idJson: none,
      idText: ids,
      label: "series",
      size: new Float64Array(count),
      sizeText: none,
      tooltip: [],
      x,
      xText: none,
      y,
      yText: none,
    },
    radius: Float64Array.from(x, (_dot, index) => 2 + (index % 4)),
    selected: -1,
    x,
    y,
  };
}

/** How far a mark is from the pointer, as hit testing measured it before its index, or null outside its hit area. */
function distanceTo(mark: Mark, px: number, py: number): number | null {
  if (mark.kind === "candle") {
    const distance = Math.abs(mark.x - px);
    return distance <= mark.width / 2 + slack ? distance : null;
  }
  if (mark.kind === "cell" || mark.kind === "rect") {
    const { rect } = mark;
    const inside =
      px >= rect.x - slack &&
      px <= rect.x + rect.width + slack &&
      py >= rect.y - slack &&
      py <= rect.y + rect.height + slack;
    return inside
      ? Math.hypot(px - (rect.x + rect.width / 2), py - (rect.y + rect.height / 2))
      : null;
  }
  if (mark.kind !== "slice") {
    return null;
  }
  const radius = Math.hypot(px - mark.cx, py - mark.cy);
  if (radius > mark.outer + slack || radius < mark.inner - slack) {
    return null;
  }
  const angle = Math.atan2(py - mark.cy, px - mark.cx);
  const turn = 2 * Math.PI;
  return angle - turn * Math.floor((angle - mark.start) / turn) <= mark.end ? 0 : null;
}

/** The id of the dot nearest `(px, py)`, walking every dot as hit testing did before its index. */
function walkedDot(model: ChartModel, px: number, py: number): string | null {
  let dot: { readonly title: string | null; readonly distance: number } | null = null;
  for (const mark of model.marks) {
    if (mark.kind === "dots") {
      for (let index = 0; index < mark.x.length; index += 1) {
        const distance = Math.hypot(px - (mark.x[index] ?? 0), py - (mark.y[index] ?? 0));
        if (
          distance <= (mark.radius[index] ?? 0) + slack &&
          (dot === null || distance <= dot.distance)
        ) {
          dot = { distance, title: mark.points.idText[index] ?? null };
        }
      }
    }
  }
  return dot?.title ?? null;
}

/** The title the mark nearest `(px, py)` reads, walking every mark as hit testing did before its index. */
function walked(model: ChartModel, px: number, py: number): string | null {
  const dot = walkedDot(model, px, py);
  if (dot !== null) {
    return dot;
  }
  let best: { readonly mark: Mark; readonly distance: number } | null = null;
  for (const mark of model.marks) {
    const distance = mark.kind === "cell" && mark.hit === null ? null : distanceTo(mark, px, py);
    if (distance !== null && (best === null || distance < best.distance)) {
      best = { distance, mark };
    }
  }
  const mark = best?.mark;
  return mark === undefined || !("hit" in mark) ? null : (mark.hit?.title ?? null);
}

/** A model of `marks`, laid out as a candle chart of 800 by 500 pixels. */
function modelWith(marks: readonly Mark[]): ChartModel {
  const base = modelOf(chartOf({ kind: "candlestick", x: "date" }), {
    frame: frameOf({ candles: tenCandles, kind: "candles" }),
    height: 500,
    width: 800,
  });
  return { ...base, marks };
}

/** Whether every pointer place reads the same title through the index as through a walk over every mark. */
function sameEverywhere(model: ChartModel, random: () => number): void {
  const places = Array.from({ length: 3000 }, (_place, index) =>
    index % 5 === 0
      ? [Math.round(random() * 820) - 10, Math.round(random() * 520) - 10]
      : [random() * 820 - 10, random() * 520 - 10],
  );
  const read = places.map(([px = 0, py = 0]) => markAt(model, px, py)?.title ?? null);
  expect(read).toStrictEqual(places.map(([px = 0, py = 0]) => walked(model, px, py)));
  expect(read.filter((title) => title !== null).length).toBeGreaterThan(100);
}

describe("hit testing through an index", () => {
  test("reads the cell, candle or slice a walk over every mark reads", () => {
    const random = seeded(7);
    sameEverywhere(modelWith([...cells(80, 50), ...slices]), random);
    sameEverywhere(modelWith([...candles(400, 2), ...candles(100, 7.5)]), random);
    sameEverywhere(modelWith([...cells(10, 4), ...candles(200, 4), ...slices]), random);
  });

  test("reads the scatter's dot a walk over every dot reads, a later one on a tie", () => {
    const random = seeded(11);
    sameEverywhere(
      modelWith([dots(4000, random, 0), dots(300, random, 1), dots(2000, random, 2)]),
      random,
    );
  });
});
