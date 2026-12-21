import { describe, expect, test } from "vite-plus/test";

import { paintChart } from "#chart/paint.ts";

import { theme } from "../theme-inputs.ts";

import { categoriesOf, modelOf as smallModel } from "./chart-model-inputs.ts";
import type { GroupSeries } from "./chart-model-inputs.ts";
import { chartOf, frameOf, modelOf, pointsOf } from "./chart-pointer-inputs.ts";

/** One call or property set on a context, by name, with its arguments or value. */
type Step = readonly [string, ...unknown[]];

/** Whether `value` takes a painter's calls as a context does: the recorder below answers every one. */
function paintsLikeContext(value: unknown): value is CanvasRenderingContext2D {
  return value instanceof Object && "measureText" in value;
}

/** A context that records what is painted on it, measuring text at 6 px a character. */
function recorder(): { readonly ctx: CanvasRenderingContext2D; readonly steps: Step[] } {
  const steps: Step[] = [];
  const target = {
    measureText: (text: string): { readonly width: number } => ({ width: text.length * 6 }),
  };
  const ctx: unknown = new Proxy(target, {
    get: (object, name) =>
      name === "measureText"
        ? object.measureText
        : (...args: unknown[]): void => {
            steps.push([String(name), ...args]);
          },
    set: (_object, name, value) => {
      steps.push([`${String(name)}=`, value]);
      return true;
    },
  });
  if (!paintsLikeContext(ctx)) {
    throw new TypeError("The recorder is no context.");
  }
  return { ctx, steps };
}

/** How many times `steps` set the gridlines' colour. */
function gridlines(steps: readonly Step[]): number {
  return steps.filter(([name, value]) => name === "strokeStyle=" && value === theme.gridline)
    .length;
}

describe(paintChart, () => {
  test("says what is missing instead of a plot, on the surface's colour", () => {
    const { ctx, steps } = recorder();
    paintChart(ctx, modelOf(chartOf({ kind: "line" }), {}), { theme });
    expect(steps.slice(0, 2)).toStrictEqual([
      ["fillStyle=", theme.background],
      ["fillRect", 0, 0, 400, 300],
    ]);
    expect(steps.filter(([name]) => name === "fillText").map(([, text]) => text)).toStrictEqual([
      "Loading…",
    ]);
  });

  test("draws a pie without axes, and a line chart with them", () => {
    const pie = recorder();
    const categories = {
      categories: ["Equity", "Bond"],
      keys: ["Equity", "Bond"],
      others: [false, false],
      series: [{ label: "mv", texts: ["60", "40"], total: "100", values: [60, 40] }],
    };
    paintChart(pie.ctx, modelOf(chartOf({ kind: "pie" }), { categories }), { theme });
    const line = recorder();
    const frame = frameOf(
      {
        kind: "series",
        series: [
          pointsOf("y", [
            [0, 10],
            [1, 20],
          ]),
        ],
      },
      { xTo: 2 },
    );
    paintChart(line.ctx, modelOf(chartOf({ kind: "line" }), { frame }), { theme });
    expect([gridlines(pie.steps), gridlines(line.steps)]).toStrictEqual([0, 1]);
  });

  test("moves an x label at the plot's end in from the canvas's edge rather than leaving it out", () => {
    const { ctx, steps } = recorder();
    const model = modelOf(chartOf({ kind: "line" }), {
      frame: frameOf({ kind: "series", series: [] }),
    });
    const ticks = [
      { label: "1M", px: 2 },
      { label: "10Y", px: 200 },
      { label: "30Y", px: model.width - 1 },
    ];
    paintChart(ctx, { ...model, empty: null, xTicks: ticks }, { theme });
    const written = steps.filter(
      ([name, text]) => name === "fillText" && ticks.some((tick) => tick.label === text),
    );
    // At 6 px a character, the first and last are kept whole on the 400 px canvas, 2 px inside its edges.
    expect(written.map(([, text, x]) => [text, x])).toStrictEqual([
      ["1M", 8],
      ["10Y", 200],
      ["30Y", model.width - 11],
    ]);
  });
});

/** A series of a grouped view, each value written as it is. */
function series(label: string, values: readonly number[]): GroupSeries {
  return { label, texts: values.map(String), values };
}

describe("a small chart's labels", () => {
  const sectors = ["Consumer staples", "Consumer discretionary", "Financials", "Energy", "Tech"];
  const categories = categoriesOf(sectors, [
    series("pnl", [1.2e6, -3e5, 9e5, 1e5, 6e5]),
    series("pnl running total", [1.2e6, 9e5, 1.8e6, 1.9e6, 2.5e6]),
  ]);
  const small = { compact: true, height: 116, width: 240 };

  /** What a chart of the sectors writes, with where the last move of the canvas or the text itself put it. */
  function writtenBy(chart: Parameters<typeof smallModel>[0]): readonly (readonly unknown[])[] {
    const { ctx, steps } = recorder();
    paintChart(ctx, smallModel(chart, { categories }, small), { theme });
    return steps.filter(([name]) => name === "fillText").map(([, ...written]) => written);
  }

  test("keep the top value's whole height and the widest's whole width on the canvas", () => {
    const values = writtenBy({ kind: "bar" }).filter(([text]) => /^-?\d+M$/u.test(String(text)));
    expect(values.length).toBeGreaterThan(1);
    // A label is a 16 px line about its middle, 6 px a character wide, and ends at its place.
    expect(Math.min(...values.map(([, , y]) => Number(y)))).toBeGreaterThanOrEqual(8);
    expect(
      Math.min(...values.map(([text, x]) => Number(x) - String(text).length * 6)),
    ).toBeGreaterThanOrEqual(2);
  });

  test.each([{ kind: "bar" }, { kind: "bar", horizontal: true }, { kind: "waterfall" }] as const)(
    "tell categories that start alike apart: %o",
    (chart) => {
      const texts = writtenBy(chart).map(([text]) => String(text));
      expect(texts.filter((text) => text.includes("stap"))).toHaveLength(1);
      expect(texts.filter((text) => text.includes("disc"))).toHaveLength(1);
    },
  );
});
