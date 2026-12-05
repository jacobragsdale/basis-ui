/* The rows behind a pivot's value, as a double click or Enter asks for them: a column the frame does not hold, under
 * column groups, asks for none. */

import { Float64, Int32, Utf8, makeData } from "apache-arrow";
import { describe, expect, test } from "vite-plus/test";

import { decodeFrame } from "#frame/frame.ts";
import type { FrameData } from "#frame/frame.ts";
import { drillAt } from "#grid/groups.ts";
import { parseLayout } from "#layout/layout.ts";

import { column, floats, frameMessage, text } from "./arrow.ts";

/** A pivot's fields: its total and one desk, with one data column, Bond's sum. */
const pivotColumns = [
  column(
    { name: "__depth", role: "depth", type: new Int32() },
    makeData({ data: new Int32Array([0, 1]), length: 2, type: new Int32() }),
  ),
  column({ name: "__kind", role: "kind", type: new Utf8() }, text(["total", "group"])),
  column({ name: "__expanded", role: "expanded", type: new Utf8() }, text(["", ""])),
  column({ name: "__label", role: "label", type: new Utf8() }, text(["Total", "Rates"])),
  column({ name: "desk", role: "group", type: new Utf8() }, text(["", "Rates"]), {
    "parallax.level": "0",
  }),
  column({ name: "sum(mv)", role: "value", type: new Float64() }, floats([3, 1]), {
    "parallax.index": "0",
    "parallax.split": '["Bond"]',
    "parallax.title": "Bond | sum(mv)",
  }),
  column({ name: "sum(mv)#text", role: "text", type: new Utf8() }, text(["3", "1"]), {
    "parallax.index": "0",
  }),
];
const decoded = decodeFrame(frameMessage(pivotColumns, 2));

/** The pivot's frame, holding its one data column at data column `firstColumn` of four. */
function pivotFrame(firstColumn: number): FrameData {
  return { ...decoded, firstColumn, totalColumns: 4 };
}

const split = parseLayout({
  dataset: "positions",
  group_by: ["desk"],
  measures: [{ aggregate: "sum", column: "mv" }],
  split_by: ["asset_class"],
});

describe("drillAt", () => {
  test("asks for the rows behind a value under its column group", () => {
    expect(drillAt({ frame: pivotFrame(1), layout: split }, 1, 1)).toStrictEqual({
      label: "Rates, Bond",
      path: ["Rates"],
      split: ["Bond"],
    });
  });

  test.each([0, 2, 3])(
    "asks for none behind data column %i, which the frame does not hold, under column groups",
    (dataColumn) => {
      expect(drillAt({ frame: pivotFrame(1), layout: split }, 1, dataColumn)).toBeNull();
    },
  );

  test("asks for a group's rows behind a column the frame does not hold when the pivot has no column groups", () => {
    const unsplit = { ...split, split_by: [] };
    expect(drillAt({ frame: pivotFrame(1), layout: unsplit }, 1, 3)).toStrictEqual({
      label: "Rates",
      path: ["Rates"],
      split: null,
    });
  });
});
