import { describe, expect, test } from "vite-plus/test";

import { decodeChartFrame } from "#frame/chart-frame.ts";
import type { ChartFrameData } from "#frame/chart-data.ts";

import { chartFrame } from "./chart-arrow.ts";

/* A chart frame's text columns are read only when a tooltip, a summary or a selection asks for them, each series' own
 * rows of them: the same text, row for row, as reading every column whole and slicing it. */

/** `count` texts of `name`, some null, as the engine writes a column of a few series. */
function texts(name: string, count: number): (string | null)[] {
  return Array.from({ length: count }, (_entry, row) =>
    row % 5 === 3 ? null : `${name} ${String(row)}`,
  );
}

/** The series ids of rows in runs of `lengths`, in order. */
function ids(lengths: readonly number[]): Uint32Array {
  return new Uint32Array(lengths.flatMap((length, id) => Array.from({ length }, () => id)));
}

/** Each run's rows of `all`, as slicing the whole column gave them. */
function runsOf(all: readonly (string | null)[], lengths: readonly number[]): (string | null)[][] {
  let from = 0;
  return lengths.map((length) => {
    from += length;
    return all.slice(from - length, from);
  });
}

function scatter(lengths: readonly number[]): {
  frame: ChartFrameData;
  columns: Record<string, (string | null)[]>;
} {
  const count = lengths.reduce((sum, length) => sum + length, 0);
  const names = [
    "x_text",
    "y_text",
    "size_text",
    "fit_text",
    "id_text",
    "id_json",
    "tooltip_0",
    "tooltip_1",
  ];
  const columns = Object.fromEntries(names.map((name) => [name, texts(name, count)]));
  const doubles = (): Float64Array => new Float64Array(count).fill(1);
  const frame = decodeChartFrame(
    chartFrame(
      { series: ids(lengths), size: doubles(), x: doubles(), y: doubles(), ...columns },
      { series: lengths.map((_length, i) => ({ column: "y", label: `s${String(i)}` })) },
    ),
  );
  return { columns, frame };
}

describe("a chart frame's text", () => {
  test.for([
    { lengths: [3, 4, 5] },
    // The window moved: the runs start elsewhere.
    { lengths: [1, 7, 2, 2] },
    { lengths: [0, 6] },
  ])(
    "reads every dot's text at every row as the whole column sliced: runs of $lengths",
    ({ lengths }) => {
      const { columns, frame } = scatter(lengths);
      const series = frame.content.kind === "points" ? frame.content.series : [];
      const read = series.map((dots) => ({
        fitText: [...dots.fitText],
        idJson: [...dots.idJson],
        idText: [...dots.idText],
        sizeText: [...dots.sizeText],
        tooltip: dots.tooltip.map((tip) => [...tip]),
        xText: [...dots.xText],
        yText: [...dots.yText],
      }));
      const of = (name: string): (string | null)[][] => runsOf(columns[name] ?? [], lengths);
      expect(read).toStrictEqual(
        lengths.map((_length, i) => ({
          fitText: of("fit_text")[i],
          idJson: of("id_json")[i],
          idText: of("id_text")[i],
          sizeText: of("size_text")[i],
          tooltip: [of("tooltip_0")[i], of("tooltip_1")[i]],
          xText: of("x_text")[i],
          yText: of("y_text")[i],
        })),
      );
      // Read again, the same text, kept.
      expect(series.map((dots) => dots.yText)).toStrictEqual(series.map((dots) => dots.yText));
      expect(series[0]?.yText).toBe(series[0]?.yText);
    },
  );

  test("decodes a series' text when it is first read, and keeps it", () => {
    const { frame } = scatter([400, 600]);
    const [first, second] = frame.content.kind === "points" ? frame.content.series : [];
    const names = ["xText", "yText", "sizeText", "fitText", "idText", "idJson", "tooltip"];
    for (const dots of [first, second]) {
      for (const name of names) {
        // Read through a getter, so nothing is decoded until a tooltip or a summary asks.
        const descriptor = Object.getOwnPropertyDescriptor(dots, name) ?? {};
        expect(["value" in descriptor, "get" in descriptor], name).toStrictEqual([false, true]);
      }
    }
    expect(second?.yText[599]).toBe("y_text 999");
    expect(second?.yText).toBe(second?.yText);
    expect(second?.tooltip).toBe(second?.tooltip);
  });

  test("reads a line's text, each index as the whole column's", () => {
    const lengths = [4, 2];
    const xText = texts("x", 6);
    const yText = texts("y", 6);
    const xJson = texts("json", 6);
    const frame = decodeChartFrame(
      chartFrame(
        {
          series: ids(lengths),
          x: new Float64Array(6),
          x_json: xJson,
          x_text: xText,
          y: new Float64Array(6),
          y_text: yText,
        },
        {
          series: [
            { column: "y", label: "a" },
            { column: "y", label: "b" },
          ],
        },
      ),
    );
    const series = frame.content.kind === "series" ? frame.content.series : [];
    for (const [i, line] of series.entries()) {
      expect([line.xText, line.yText, line.xJson]).toStrictEqual([
        runsOf(xText, lengths)[i],
        runsOf(yText, lengths)[i],
        runsOf(xJson, lengths)[i],
      ]);
    }
  });

  test("refuses a text column that is not text when the frame is decoded, before any is read", () => {
    expect(() =>
      decodeChartFrame(
        chartFrame(
          {
            series: ids([1]),
            x: new Float64Array(1),
            x_json: ["1"],
            x_text: new Float64Array(1),
            y: new Float64Array(1),
            y_text: ["a"],
          },
          { series: [{ column: "y", label: "a" }] },
        ),
      ),
    ).toThrow("must hold text");
  });
});
