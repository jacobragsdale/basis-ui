import { tableFromIPC } from "apache-arrow";
import { describe, expect, test } from "vite-plus/test";

import { aggregateProblem, columnsOf } from "#chart/small-data.ts";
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
    expect(table.values["day"]).toStrictEqual(["2026-11-12", null, null]);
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

  test("makes ISO timestamps times: instants with an offset, wall-clock times without, and text when mixed", () => {
    const instants = ["2026-11-12T09:30:00-05:00", null, "2026-11-12 14:31Z"];
    const zoned = tableOf(instants);
    expect([zoned.kinds, zoned.values]).toStrictEqual([
      { value: "timestamp" },
      { value: ["2026-11-12T14:30:00.000000Z", null, "2026-11-12T14:31:00.000000Z"] },
    ]);
    const made = zoned.bytes?.();
    const column = made === undefined ? null : tableFromIPC(new Uint8Array(made)).getChild("value");
    expect([String(column?.type), column?.get(0)]).toStrictEqual([
      "Timestamp<MILLISECOND, UTC>",
      Date.UTC(2026, 10, 12, 14, 30),
    ]);
    // Python writes a time without a zone so, to the microsecond; a chart draws it to the millisecond.
    const local = tableOf(["2026-11-12T09:30:00.123456"]);
    expect([local.kinds, local.values]).toStrictEqual([
      { value: "timestamp" },
      { value: ["2026-11-12T09:30:00.123000"] },
    ]);
    expect(tableOf(["2026-11-12T09:30:00", "2026-11-12T09:30:00Z"]).kinds).toStrictEqual({
      value: "text",
    });
  });

  test("refuses a timestamp of no day or no time, rather than read it as another", () => {
    for (const time of ["2026-02-30T09:30:00Z", "2026-11-12T25:00:00"]) {
      expect(tableOf([time]).problem).toBe(
        `Column value holds "${time}" in row 1, which is not a time: give its times as ISO timestamps`,
      );
    }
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
    expect([day.problem, day.kinds, day.values["value"]]).toStrictEqual([
      null,
      { value: "date" },
      ["2026-11-12"],
    ]);
    // A local midnight in New York, as `new Date(2026, 10, 12)` makes one there, is 05:00 in UTC.
    const local = tableOf([new Date("2026-11-12T05:00:00Z")]);
    expect([local.problem, local.kinds, local.values["value"]]).toStrictEqual([
      null,
      { value: "timestamp" },
      ["2026-11-12T05:00:00.000000Z"],
    ]);
    expect(tableOf([new Date(Number.NaN)]).problem).toMatch(/the Date Invalid Date/u);
  });

  test("read an object with toJSON as what it gives, as JSON did, and an object whose toJSON throws as a problem", () => {
    const decimal = { toJSON: (): string => "101.25" };
    const dated = { toJSON: (): Date => new Date("2026-11-12T00:00:00Z") };
    const table = tableOf([decimal, "99.50"]);
    expect([table.problem, table.kinds, table.values["value"]]).toStrictEqual([
      null,
      { value: "text" },
      ["101.25", "99.50"],
    ]);
    expect(tableOf([99.5, { toJSON: (): number => 99.5 }]).kinds).toStrictEqual({
      value: "number",
    });
    expect(tableOf([dated]).kinds).toStrictEqual({ value: "date" });
    expect(tableOf([{ toJSON: (): undefined => undefined }]).values["value"]).toStrictEqual([null]);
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
    expect([table.problem, table.values["toString"]]).toStrictEqual([null, [null, null]]);
    const own = tableContent(rows, ["constructor"]);
    expect(smallTable(own).values["constructor"]).toStrictEqual([3, null]);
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
    expect([table.problem, table.values["exposure"]]).toStrictEqual([null, [6]]);
  });
});

describe(columnsOf, () => {
  test("reads the columns a chart's settings name: a right axis, events, and a scatter's id and size", () => {
    const columns = columnsOf(
      { kind: "scatter", x: "date", y: [] },
      {
        events: "dividend",
        id: "cusip",
        size: "traded",
        y_right: ["spread"],
      },
    );
    expect(columns).toStrictEqual(["date", "spread", "dividend", "traded", "cusip"]);
  });
});

describe("a small chart's aggregate", () => {
  const rows = [
    { fund: "Atlas", par: 5, sector: "Rates" },
    { fund: "Atlas", par: null, sector: "Credit" },
    { fund: "Atlas", par: 3, sector: "Credit" },
    { fund: "Boreal", par: 4, sector: "Credit" },
  ];
  const table = smallTable(tableContent(rows, ["sector", "par", "fund"]));
  const bars = { kind: "bar", x: "sector", y: "par" } as const;

  test("is needed once two rows give the same x a value, and not for a row that gives none", () => {
    expect(aggregateProblem(bars, table)).toBe(
      'Rows 3 and 4 share sector "Credit", and a bar chart draws one value for each: give aggregate="sum" for amounts that add up, aggregate="mean" for prices or yields, or one row for each',
    );
    expect(aggregateProblem({ ...bars, aggregate: "sum" }, table)).toBeNull();
    expect(aggregateProblem({ ...bars, series: "fund" }, table)).toBeNull();
  });

  test("is refused by a chart that draws every row", () => {
    const line = { ...bars, kind: "line" } as const;
    expect(aggregateProblem(line, table)).toBeNull();
    expect(aggregateProblem({ ...line, aggregate: "mean" }, table)).toMatch(
      /^A line chart draws every row, and takes no aggregate/u,
    );
  });
});
