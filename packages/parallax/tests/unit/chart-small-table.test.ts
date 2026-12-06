import { tableFromIPC } from "apache-arrow";
import { describe, expect, test } from "vite-plus/test";

import { columnsOf } from "#chart/small-data.ts";
import { smallTable, tableContent } from "#chart/small-table.ts";

/** The table of one column of `values`, or why there is none. */
function tableOf(values: readonly unknown[]): ReturnType<typeof smallTable> {
  return smallTable(
    tableContent(
      values.map((value) => ({ value })),
      ["value"],
    ),
  );
}

describe("a small chart's table", () => {
  test("is the same for rows of the same plotted content, and reads only the columns plotted", () => {
    const rows = [{ desk: { name: "Atlas" }, exposure: 3, sector: "Rates" }];
    const rebuilt = [{ desk: { name: "Boreal" }, exposure: 3, sector: "Rates" }];
    expect(tableContent(rows, ["sector", "exposure"])).toBe(
      tableContent(rebuilt, ["sector", "exposure"]),
    );
    expect(smallTable(tableContent(rows, ["sector", "exposure"])).problem).toBeNull();
  });

  test("types each column by its values, absent and non-finite values missing", () => {
    const table = smallTable(
      tableContent(
        [
          { day: "2026-11-12", on: true, pnl: 1, sector: "Rates" },
          { day: null, on: false, pnl: Number.NaN, sector: "Credit" },
          { on: null, pnl: Number.POSITIVE_INFINITY },
        ],
        ["day", "on", "pnl", "sector"],
      ),
    );
    expect([table.problem, table.kinds]).toStrictEqual([
      null,
      { day: "date", on: "boolean", pnl: "number", sector: "text" },
    ]);
    expect(table.xValues).toStrictEqual(["2026-11-12", null, null]);
  });

  test("refuses a date that is no day, rather than read it as another", () => {
    for (const day of [
      "0000-00-00",
      "2026-13-01",
      "2026-02-30",
      "2025-02-29",
      "1900-02-29",
      "2026-04-31",
    ]) {
      expect(tableOf(["2026-11-12", day]).problem).toBe(
        `Column value holds "${day}" in row 2, which is not a day: give its dates as YYYY-MM-DD`,
      );
    }
    expect(tableOf(["2024-02-29"]).kinds).toStrictEqual({ value: "date" });
  });

  test("makes each date its day, a year below 100 and a leap day included, in bytes made when asked for", () => {
    const days = ["2024-02-29", null, "0050-03-01", "2000-02-29", "1969-12-31"];
    const { bytes } = tableOf(days);
    const made = bytes?.();
    const column = made === undefined ? null : tableFromIPC(new Uint8Array(made)).getChild("value");
    const read: unknown[] = column === null || column === undefined ? [] : [...column];
    expect(
      read.map((day) => (typeof day === "number" ? new Date(day).toISOString().slice(0, 10) : day)),
    ).toStrictEqual(days);
    expect(bytes?.()).not.toBe(made);
  });

  test("refuses values of several kinds, or of none a chart draws, rather than throw", () => {
    expect(tableOf([3, "N/A"]).problem).toMatch(
      /^Column value mixes kinds of value, such as "N\/A" in row 2/u,
    );
    expect(tableOf([{ amount: 3 }]).problem).toMatch(
      /^Column value holds \{"amount":3\} in row 1/u,
    );
    expect(tableOf([3, "N/A"]).bytes).toBeNull();
  });
});

describe("a small chart's rows", () => {
  test("give a problem, never a throw, for values JSON cannot write", () => {
    const circular: Record<string, unknown> = {};
    circular["self"] = circular;
    expect(tableOf([1, 2n]).problem).toMatch(/^Column value holds the bigint 2n in row 2: /u);
    expect(tableOf([circular]).problem).toMatch(
      /^Column value holds a object JSON cannot write in row 1: /u,
    );
    expect(tableOf([(): number => 1]).problem).toMatch(
      /^Column value holds a function in row 1: /u,
    );
  });

  test("take a Date at a day's midnight in UTC as that day, any other as its timestamp, and refuse an invalid one", () => {
    const day = tableOf([new Date("2026-11-12T00:00:00Z")]);
    expect([day.problem, day.kinds, day.xValues]).toStrictEqual([
      null,
      { value: "date" },
      ["2026-11-12"],
    ]);
    // A local midnight in New York, as `new Date(2026, 10, 12)` makes one there, is 05:00 in UTC: JSON's text.
    const local = tableOf([new Date("2026-11-12T05:00:00Z")]);
    expect([local.problem, local.kinds, local.xValues]).toStrictEqual([
      null,
      { value: "text" },
      ["2026-11-12T05:00:00.000Z"],
    ]);
    expect(tableOf([new Date(Number.NaN)]).problem).toMatch(/the Date Invalid Date/u);
  });

  test("read an object with toJSON as what it gives, as JSON did, and an object whose toJSON throws as a problem", () => {
    const decimal = { toJSON: (): string => "101.25" };
    const dated = { toJSON: (): Date => new Date("2026-11-12T00:00:00Z") };
    const table = tableOf([decimal, "99.50"]);
    expect([table.problem, table.kinds, table.xValues]).toStrictEqual([
      null,
      { value: "text" },
      ["101.25", "99.50"],
    ]);
    expect(tableOf([99.5, { toJSON: (): number => 99.5 }]).kinds).toStrictEqual({
      value: "number",
    });
    expect(tableOf([dated]).kinds).toStrictEqual({ value: "date" });
    expect(tableOf([{ toJSON: (): undefined => undefined }]).xValues).toStrictEqual([null]);
    const broken = {
      toJSON: (): string => {
        throw new Error("no rate");
      },
    };
    expect(tableOf([broken]).problem).toMatch(
      /holds a value whose toJSON threw: no rate in row 1/u,
    );
  });

  test("read a getter that throws as a problem, never a throw out of render", () => {
    const quote = {
      get price(): number {
        throw new Error("stale quote");
      },
    };
    expect(() => tableContent([quote], ["price"])).not.toThrow();
    const content = tableContent([quote], ["price"]);
    expect(smallTable(content).problem).toMatch(
      /^Column price holds a value whose getter threw: stale quote in row 1/u,
    );
  });

  test("read a column named as every object's member, such as constructor or toString, as none on plain rows", () => {
    const rows: readonly object[] = [{ constructor: 3, value: 1 }, { value: 2 }];
    const table = smallTable(tableContent(rows, ["toString", "constructor"]));
    expect([table.problem, table.xValues]).toStrictEqual([null, [null, null]]);
    const own = tableContent(rows, ["constructor"]);
    expect(smallTable(own).xValues).toStrictEqual([3, null]);
  });

  test("read a row's inherited properties and getters, as a class's instances have", () => {
    class Position {
      readonly #quantity: number;
      public constructor(quantity: number) {
        this.#quantity = quantity;
      }
      public get exposure(): number {
        return this.#quantity * 2;
      }
    }
    const table = smallTable(tableContent([new Position(3)], ["exposure"]));
    expect([table.problem, table.xValues]).toStrictEqual([null, [6]]);
  });
});

describe(columnsOf, () => {
  test("reads the columns a chart's settings name: a right axis, events, a candle's prices and panes", () => {
    const columns = columnsOf(
      { kind: "candlestick", x: "date", y: [] },
      {
        events: "dividend",
        ohlc: { close: "c", high: "h", low: "l", open: "o" },
        panes: [{ columns: ["volume"] }],
        volume: "traded",
        y_right: ["spread"],
      },
    );
    expect(columns).toStrictEqual([
      "date",
      "spread",
      "dividend",
      "o",
      "h",
      "l",
      "c",
      "traded",
      "volume",
    ]);
  });
});
