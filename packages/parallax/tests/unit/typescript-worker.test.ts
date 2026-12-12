import { create } from "@bufbuild/protobuf";
import { Decimal, Float64, Int64, Table, Utf8, tableFromIPC, vectorFromArray } from "apache-arrow";
import { describe, expect, test } from "vite-plus/test";
import { decodeFrame } from "#frame/frame.ts";
import type { FrameData } from "#frame/frame.ts";
import { parseLayout } from "#layout/layout.ts";
import type { LayoutInput } from "#layout/layout.ts";
import { FrameSchema } from "#proto/parallax_pb.ts";
import { Batch } from "#prototype/ipc.ts";
import { load } from "#prototype/load.ts";
import { Query } from "#prototype/query.ts";
import { Source } from "#prototype/table.ts";
import { frame, viewOf } from "#prototype/view.ts";
import type { View } from "#prototype/view.ts";

const viewport = { firstRow: 0n, firstColumn: 0, rowCount: 100n, columnCount: 100 };
const request = {
  bytes: null,
  expectedBytes: null,
  kind: "load",
  dataset: "data",
  id: 1,
  primaryKey: null,
  nowMicros: 1,
  sourceAsOfMicros: null,
  maxRows: 100,
} as const;
function decoded(view: View): FrameData {
  return decodeFrame(create(FrameSchema, frame(view, viewport)));
}
function decimalBytes(values: (bigint | null)[]): Uint8Array {
  const batch = new Batch();
  batch.add("amount", values, { type: new Decimal(2, 38) });
  batch.add(
    "book",
    values.map((_value, index) => (index % 2 ? "Aa" : "BB")),
  );
  return batch.bytes(values.length);
}
function decimalQuery(values: (bigint | null)[]): Query {
  const bytes = decimalBytes(values);
  return new Query(new Source(tableFromIPC(bytes)), null);
}

const sum = { aggregate: "sum", column: "amount" } as const;
const totals = parseLayout({
  measures: [sum, { aggregate: "count", column: "amount" }, { aggregate: "count_all" }],
});
describe("TypeScript exact aggregation", () => {
  test.each([2n ** 52n, 2n ** 53n - 1n, 2n ** 53n, 2n ** 63n - 1n, 2n ** 96n])(
    "cancels %s without losing the last cent",
    (amount) => {
      const query = decimalQuery([amount, 1n, -amount, null]);
      const actual = decoded(viewOf(query, totals));
      expect(actual.columns.map((column) => column.copy(0))).toEqual(["0.01", "3", "4"]);
      expect(actual.columns[0]?.value(0)).toEqual({ kind: "decimal", scale: 2, unscaled: 1n });
    },
  );
  test("marks 38-digit overflow in a child and still produces an exact parent", () => {
    const amount = 10n ** 38n - 1n;
    const query = decimalQuery([amount, -amount, 1n]);
    const result = decoded(viewOf(query, { ...totals, group_by: ["book"] }));
    expect(result.columns[0]?.copy(0)).toBe("0.01");
    expect(result.columns[0]?.value(2)).toEqual({ kind: "null" });
    expect(result.columns[0]?.flag(2)).toBe("overflow");
    expect(result.columns[0]?.copy(2)).toBe("overflow");
  });
  test("keeps null sums separate from zero and exact decimal operands separate above 2^53", () => {
    const query = decimalQuery([9_007_199_254_740_992n, 9_007_199_254_740_993n, null]);
    const select = (value: string): View =>
      viewOf(query, parseLayout({ filters: [{ column: "amount", op: "eq", value }] }));
    expect([...select("90071992547409.93").order]).toEqual([1]);
    expect(() => select("1.123")).toThrow(/scale/u);
    const blank = decoded(viewOf(decimalQuery([null, null]), totals));
    expect(blank.columns.map((column) => column.copy(0))).toEqual(["", "0", "2"]);
  });
});

const data = new Table({
  id: vectorFromArray([4n, 2n, 1n, 3n, 5n], new Int64()),
  desk: vectorFromArray(["BB", "Aa", "BB", null, "aA"], new Utf8()),
  value: vectorFromArray([0, -0, Number.NaN, 1, 1], new Float64()),
});
const query = new Query(new Source(data), "id");
function rows(layout: LayoutInput): number[] {
  return [...viewOf(query, parseLayout(layout)).order];
}

describe("TypeScript flat and grouped views", () => {
  test.each([
    ["is_null", [3]],
    ["is_not_null", [2, 1, 0, 4]],
    ["eq", [2, 0]],
    ["ne", [1, 4]],
    ["gt", []],
    ["ge", [2, 0]],
    ["lt", [1, 4]],
    ["le", [2, 1, 0, 4]],
    ["in", [2, 3, 0]],
    ["not_in", [1, 4]],
    ["contains", [2, 0]],
    ["not_contains", [1, 3, 4]],
    ["starts_with", [2, 0]],
    ["ends_with", [2, 0]],
  ] as const)("filters %s including nulls and colliding UTF-8 hashes", (op, expected) => {
    const value = op === "contains" || op === "not_contains" ? "b" : "BB";
    expect(
      rows({
        filters: [{ column: "desk", op, value, values: op === "in" ? ["BB", null] : ["BB"] }],
      }),
    ).toEqual(expected);
  });
  test("breaks ties by primary key, normalizes NaN and keeps null last both ways", () => {
    expect(rows({ sort: [{ column: "value" }] })).toEqual([1, 0, 3, 4, 2]);
    expect(rows({ sort: [{ column: "value", descending: true }] })).toEqual([3, 4, 1, 0, 2]);
    expect(rows({ sort: [{ column: "value" }, { column: "desk" }] })).toEqual([1, 0, 4, 3, 2]);
    expect(rows({ search: "aa" })).toEqual([1, 4]);
  });
  test("reuses only a matching tree and handles null paths", () => {
    const layout = parseLayout({
      group_by: ["desk", "desk"],
      measures: [{ aggregate: "count_all" }],
    });
    const first = viewOf(query, layout);
    const changed = { ...layout, expanded: [{ path: [null], expanded: true }] };
    const expanded = viewOf(query, changed, first);
    expect(expanded.grouped).toBe(first.grouped);
    expect(expanded.order).toEqual(viewOf(query, changed).order);
    expect(expanded.order.length).toBe(first.order.length + 1);
    expect(viewOf(query, { ...layout, search: "BB" }, expanded).grouped).not.toBe(first.grouped);
  });
  test("refuses unsupported layouts and invalid keys", () => {
    expect(() => rows({ detail: true })).toThrow(/basic pivots/u);
    expect(() => rows({ measures: [{ aggregate: "mean", column: "value" }] })).toThrow(/mean/u);
    expect(() => rows({ measures: [{ aggregate: "sum", column: "value" }] })).toThrow(/integer/u);
    expect(() => rows({ columns: ["missing"] })).toThrow(/Unknown/u);
    expect(() => new Query(new Source(data), "desk")).toThrow(/primary key/u);
  });
});

describe("TypeScript Arrow loads", () => {
  const bytes = decimalBytes([null, 42n, -1n]);
  test.each([1, 17, 129])("handles %i-byte chunks", (size) => {
    const pieces = Array.from({ length: Math.ceil(bytes.length / size) }, (_item, index) =>
      bytes.slice(index * size, (index + 1) * size),
    );
    const loaded = load(request, pieces, 1n);
    expect(decoded(viewOf(loaded.query, totals)).columns[0]?.copy(0)).toBe("0.41");
  });
  test("refuses oversize and corrupt streams", () => {
    expect(() => load({ ...request, maxRows: 2 }, [bytes], 1n)).toThrow(/Too many rows/u);
    expect(() => load(request, [bytes.slice(0, 19)], 1n)).toThrow();
    expect(() => load(request, [new Uint8Array(10)], 1n)).toThrow();
  });
});

describe("TypeScript query boundaries", () => {
  test("keeps a stable permutation across several bytes, nulls and negative offsets", () => {
    const keys = [-4_294_967_297n, 1n, 0n, null, 256n, 1n, 65_536n, 255n, 9_007_199_254_740_000n];
    const amounts = decimalQuery(keys);
    for (const descending of [true, false]) {
      const layout = parseLayout({ sort: [{ column: "amount", descending }] });
      const ordered = viewOf(amounts, layout);
      const expected = descending ? [8, 6, 4, 7, 1, 5, 2, 0, 3] : [0, 2, 1, 5, 7, 4, 6, 8, 3];
      expect([...ordered.order]).toEqual(expected);
    }
  });
  test("caps the split before allocating a dense table of measures", () => {
    const names = Array.from({ length: 1000 }, (_item, row) => String(row));
    const table = new Table({ name: vectorFromArray(names, new Utf8()) });
    const many = new Query(new Source(table), null);
    const layout = parseLayout({ split_by: ["name"], measures: [{ aggregate: "count_all" }] });
    expect(() => viewOf(many, layout)).toThrow(/Too many split columns/u);
  });
  test("repairs an out-of-range viewport without moving a one-off copy", () => {
    const view = viewOf(query, parseLayout({}));
    const past = { ...viewport, firstRow: 99n };
    expect(frame(view, past).firstRow).toBe(0n);
    expect(frame(view, past, true).firstRow).toBe(99n);
    const copy = frame(view, past, true);
    expect(decodeFrame(create(FrameSchema, copy)).rowCount).toBe(0);
  });
  test("counts NaNs on load and refuses a stream cut off after the last data batch", () => {
    const batch = new Batch();
    batch.add("price", [1, Number.NaN, null], { type: new Float64() });
    const bytes = batch.bytes(3);
    const loaded = load(request, [bytes], 1n);
    expect(loaded.nansToNull).toEqual([{ column: "price", count: 1n }]);
    expect(() => load(request, [bytes.slice(0, -8)], 1n)).toThrow(/Incomplete/u);
  });
});
