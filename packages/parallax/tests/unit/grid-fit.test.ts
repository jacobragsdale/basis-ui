/* Fitting columns to their values: a frame with no column due, as a scroll's, measures nothing and sets no font,
 * since setting a canvas's font makes the browser parse it as CSS. */

import { Float64, Utf8 } from "apache-arrow";
import { describe, expect, test } from "vite-plus/test";

import { decodeFrame } from "#frame/frame.ts";
import { ColumnFitter } from "#grid/fit.ts";
import { metricsOf } from "#grid/paint/metrics.ts";
import { TextWidths } from "#grid/paint/text.ts";
import { parseLayout } from "#layout/layout.ts";
import { defaultTheme } from "#theme/read.ts";

import { column, floats, frameMessage, text } from "./arrow.ts";

const frameColumns = [
  column({ name: "book", role: "value", type: new Utf8() }, text(["Atlas", "Boreal"]), {
    "parallax.index": "0",
    "parallax.title": "book",
  }),
  column({ name: "book#text", role: "text", type: new Utf8() }, text(["Atlas", "Boreal"]), {
    "parallax.index": "0",
  }),
  column({ name: "amount", role: "value", type: new Float64() }, floats([-50, 2.5]), {
    "parallax.index": "1",
    "parallax.title": "amount",
  }),
  column({ name: "amount#text", role: "text", type: new Utf8() }, text(["-50.00", "2.50"]), {
    "parallax.index": "1",
  }),
];

/** Whether `value` takes the calls fitting makes, as a context does: the fake below answers each one. */
function measuresLikeContext(value: unknown): value is CanvasRenderingContext2D {
  return value instanceof Object && "measureText" in value;
}

/** A context whose characters are each 7 pixels wide, which counts the fonts set on it and the texts it measures. */
function counting(): { context: CanvasRenderingContext2D; calls: string[] } {
  const calls: string[] = [];
  const fake: unknown = {
    get font(): string {
      return "";
    },
    set font(value: string) {
      calls.push(`font ${value}`);
    },
    get letterSpacing(): string {
      return "";
    },
    set letterSpacing(_value: string) {
      calls.push("spacing");
    },
    measureText: (value: string): { width: number } => {
      calls.push(`measure ${value}`);
      return { width: 7 * value.length };
    },
  };
  if (!measuresLikeContext(fake)) {
    throw new TypeError("The fake is no context.");
  }
  return { calls, context: fake };
}

describe(ColumnFitter, () => {
  test("measures a frame's columns once, and sets no font for a frame with none due", () => {
    const theme = defaultTheme("light");
    const { calls, context } = counting();
    const ruler = { context, metrics: metricsOf(theme), theme, widths: new TextWidths() };
    const frame = decodeFrame(frameMessage(frameColumns, 2));
    const layout = parseLayout({});
    const fitter = new ColumnFitter();
    expect(fitter.fit(ruler, frame, layout)).toBe(true);
    expect(calls.some((call) => call.startsWith("measure"))).toBe(true);
    const before = calls.length;
    expect(fitter.fit(ruler, frame, layout)).toBe(false);
    expect(calls.slice(before)).toStrictEqual([]);
  });
});
