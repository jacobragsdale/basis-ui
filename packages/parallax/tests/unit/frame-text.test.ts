import { Float64, Uint8, Utf8, makeData } from "apache-arrow";
import { describe, expect, test } from "vite-plus/test";

import { decodeFrame } from "#frame/frame.ts";
import { FrameError } from "#frame/readers.ts";

import { column, floats, frameMessage, text } from "./arrow.ts";
import type { Column } from "./arrow.ts";

function decode(columns: readonly Column[], rows: number): ReturnType<typeof decodeFrame> {
  return decodeFrame(frameMessage(columns, rows));
}

describe("decodeFrame, for text shown as it is", () => {
  test("reads text shown as it is, which comes without display text, as its values, a null as nothing", () => {
    const bytes = new TextEncoder().encode("RatesCredit");
    // Three desks, the second null.
    const desks = makeData({
      data: bytes,
      length: 3,
      nullBitmap: new Uint8Array([0b101]),
      nullCount: 1,
      type: new Utf8(),
      valueOffsets: new Int32Array([0, 5, 5, 11]),
    });
    const desk = column({ name: "desk", role: "value", type: new Utf8() }, desks, {
      "parallax.index": "0",
    });
    const deskText = column(
      { name: "desk#text", role: "text", type: new Utf8() },
      text(["Rates", "", "Credit"]),
      { "parallax.index": "0" },
    );
    const pnl = column({ name: "pnl", role: "value", type: new Float64() }, floats([1, 2, 3]), {
      "parallax.index": "1",
    });
    const pnlText = column(
      { name: "pnl#text", role: "text", type: new Utf8() },
      text(["1.00", "2.00", "3.00"]),
      { "parallax.index": "1" },
    );
    const sent = decode([desk, deskText, pnl, pnlText], 3).columns;
    const asIs = decode([desk, pnl, pnlText], 3).columns;
    // Every column's text, value and copy, at every row, as when the text was sent.
    const read = (columns: typeof sent): unknown =>
      columns.map((entry) =>
        [0, 1, 2].map((row) => [entry.text(row), entry.value(row), entry.copy(row)]),
      );
    expect(read(asIs)).toStrictEqual(read(sent));
    expect(asIs[0]?.text(1)).toBe("");
    expect(asIs[0]?.value(1)).toStrictEqual({ kind: "null" });
    // Numbers, and flagged text, still need display text of their own.
    expect(() => decode([desk, pnl], 3)).toThrow(FrameError);
    const flags = column(
      { name: "desk#flag", role: "flag", type: new Uint8() },
      makeData({ data: new Uint8Array([0, 0, 0]), length: 3, type: new Uint8() }),
      { "parallax.index": "0" },
    );
    expect(() => decode([desk, flags, pnl, pnlText], 3)).toThrow(FrameError);
  });
});
