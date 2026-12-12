import { compare, ordered } from "./order.ts";
import { DataType } from "apache-arrow";
import type { Layout, LayoutFilter, LayoutScalar } from "#layout/layout.ts";
import type { Column, Key, Source } from "./source.ts";

const millisPerDay = 86_400_000;
const maxOrders = 8;

function exact(value: LayoutScalar, scale: number): number | bigint {
  const text = String(value);
  const [whole = "", fraction = ""] = text.split(".");
  if (
    !/^-?\d+(?:\.\d+)?$/u.test(text) ||
    fraction.length > scale ||
    (typeof value === "number" && !Number.isSafeInteger(value) && Number.isInteger(value))
  ) {
    throw new Error("Use an exact value at the column's scale.");
  }
  const unscaled = BigInt(whole + fraction.padEnd(scale, "0"));
  return Number.isSafeInteger(Number(unscaled)) ? Number(unscaled) : unscaled;
}

function scalar(column: Column, value: LayoutScalar): Key {
  const type: unknown = column.field.type;
  if (DataType.isBool(type) && typeof value === "boolean") {
    return value;
  }
  if (DataType.isFloat(type) && typeof value === "number") {
    return value;
  }
  if (DataType.isDate(type) && typeof value === "string") {
    const time = Date.parse(value);
    if (Number.isFinite(time) && new Date(time).toISOString().startsWith(`${value}T`)) {
      return time / millisPerDay;
    }
  }
  throw new Error(`Invalid filter for ${column.field.name}.`);
}

function operand(column: Column, value: LayoutScalar): Key {
  const type: unknown = column.field.type;
  if (DataType.isDecimal(type)) {
    return exact(value, type.scale);
  }
  if (DataType.isInt(type)) {
    return exact(value, 0);
  }
  if (DataType.isUtf8(type) && typeof value === "string") {
    return value;
  }
  return scalar(column, value);
}
type Match = (value: Key) => boolean;
type Test = (row: number) => boolean;

function textMatch(op: LayoutFilter["op"], target: Key): Match {
  if (typeof target !== "string") {
    throw new TypeError("Text filter requires text.");
  }
  const needle = target.toLowerCase();
  if (op === "starts_with") {
    return (item) => typeof item === "string" && item.toLowerCase().startsWith(needle);
  }
  if (op === "ends_with") {
    return (item) => typeof item === "string" && item.toLowerCase().endsWith(needle);
  }
  return (item) =>
    (typeof item === "string" && item.toLowerCase().includes(needle)) === (op === "contains");
}

function greater(op: LayoutFilter["op"], target: Key): Match {
  if (op === "gt") {
    return (item) => item !== null && compare(item, target) > 0;
  }
  if (op === "ge") {
    return (item) => item !== null && compare(item, target) >= 0;
  }
  return textMatch(op, target);
}

function comparison(op: LayoutFilter["op"], target: Key): Match {
  if (op === "eq") {
    return (item) => item === target;
  }
  if (op === "ne") {
    return (item) => item !== null && item !== target;
  }
  if (op === "lt") {
    return (item) => compare(item, target) < 0;
  }
  if (op === "le") {
    return (item) => compare(item, target) <= 0;
  }
  return greater(op, target);
}

function matches(column: Column, filter: LayoutFilter): Match {
  const { op, value, values } = filter;
  if (op === "is_null") {
    return (item) => item === null;
  }
  if (op === "is_not_null") {
    return (item) => item !== null;
  }
  if (op === "in" || op === "not_in") {
    const set = new Set(
      values.map((item) => (item === null && op === "in" ? null : operand(column, item))),
    );
    return (item) => (op === "in" ? set.has(item) : item !== null && !set.has(item));
  }
  return comparison(op, operand(column, value));
}
function testColumn(column: Column, match: Match): Test {
  if (DataType.isUtf8(column.field.type)) {
    const { ids, labels } = column.dictionary;
    const passes = labels.map((label) => match(label));
    return (row) => passes[ids[row] ?? 0] === true;
  }
  const read = column.accessor();
  return (row) => match(read(row));
}

function flatColumns(source: Source, layout: Layout): string[] {
  const names =
    layout.columns.length > 0
      ? layout.columns
      : source.table.schema.fields.map((field) => field.name);
  return [...layout.pinned, ...names.filter((name) => !layout.pinned.includes(name))];
}

function tests(source: Source, layout: Layout): Test[] {
  const conditions = layout.filters.map((filter) => {
    const any = [filter.column, ...filter.columns].map((name) => {
      const column = source.column(name);
      return testColumn(column, matches(column, filter));
    });
    return any[0] !== undefined && any.length === 1
      ? any[0]
      : (row: number): boolean => any.some((test) => test(row));
  });
  if (layout.search !== "") {
    const needle = layout.search.toLowerCase();
    const groups = [...layout.group_by, ...layout.split_by];
    const names = groups.length > 0 ? groups : flatColumns(source, layout);
    const columns = names
      .map((name) => source.column(name))
      .filter((column) => DataType.isUtf8(column.field.type));
    const any = columns.map((column) =>
      testColumn(
        column,
        (value) => typeof value === "string" && value.toLowerCase().includes(needle),
      ),
    );
    conditions.push((row) => any.some((test) => test(row)));
  }
  return conditions;
}

function select(order: Uint32Array, conditions: Test[]): Uint32Array {
  const selected = new Uint32Array(order.length);
  let count = 0;
  const test = conditions.length === 1 ? conditions[0] : undefined;
  for (const row of order) {
    if (test ? test(row) : conditions.every((check) => check(row))) {
      selected[count] = row;
      count += 1;
    }
  }
  return selected.subarray(0, count);
}

/** One bounded sort cache per table version. Filtered views share the sorted permutation. */
class Query {
  public readonly source: Source;
  readonly #ties: Uint32Array;
  readonly #orders = new Map<string, Uint32Array>();

  public constructor(source: Source, primaryKey: string | null) {
    this.source = source;
    this.#ties = new Uint32Array(source.table.numRows);
    for (let index = 0; index < this.#ties.length; index += 1) {
      this.#ties[index] = index;
    }
    if (primaryKey !== null) {
      this.#validate(source.column(primaryKey));
    }
  }

  #validate(column: Column): void {
    const read = column.accessor();
    let sorted = true;
    for (let index = 1; index < this.#ties.length; index += 1) {
      if (compare(read(index - 1), read(index)) >= 0) {
        sorted = false;
        break;
      }
    }
    if (!sorted) {
      ordered(this.#ties, column, false);
    }
    this.#unique(read);
  }
  #unique(read: (row: number) => Key): void {
    let last: Key = null;
    for (const row of this.#ties) {
      const value = read(row);
      if (value === null || value === last) {
        throw new Error("Null or duplicate primary key.");
      }
      last = value;
    }
  }

  #order(layout: Layout): Uint32Array {
    if (layout.sort.length === 0) {
      return this.#ties;
    }
    const key = JSON.stringify(layout.sort);
    const hit = this.#orders.get(key);
    if (hit !== undefined) {
      return hit;
    }
    return this.#sort(layout, key);
  }
  #sort(layout: Layout, key: string): Uint32Array {
    const order = new Uint32Array(this.#ties);
    for (const sort of layout.sort.toReversed()) {
      ordered(order, this.source.column(sort.column), sort.descending);
    }
    const oldest = this.#orders.keys().next().value;
    if (this.#orders.size >= maxOrders && oldest !== undefined) {
      this.#orders.delete(oldest);
    }
    this.#orders.set(key, order);
    return order;
  }

  public rows(layout: Layout): Uint32Array {
    const order = this.#order(layout);
    const conditions = tests(this.source, layout);
    if (conditions.length === 0) {
      return order;
    }
    return select(order, conditions);
  }
}
export { flatColumns, Query };
