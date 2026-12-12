import { DataType } from "apache-arrow";
import type { Column, Key } from "./source.ts";
import { radix } from "./radix.ts";

function direction(left: NonNullable<Key>, right: NonNullable<Key>, descending: boolean): number {
  if (typeof left === "string" && typeof right === "string") {
    const foldedLeft = left.toLowerCase();
    const foldedRight = right.toLowerCase();
    if (foldedLeft !== foldedRight) {
      return foldedLeft < foldedRight === descending ? 1 : -1;
    }
  }
  if (left === right) {
    return 0;
  }
  return left < right === descending ? 1 : -1;
}

function compare(left: Key, right: Key, descending = false): number {
  if (left === right) {
    return 0;
  }
  if (left === null) {
    return 1;
  }
  if (right === null) {
    return -1;
  }
  return direction(left, right, descending);
}
const orders = new WeakMap<readonly (string | null)[], Uint32Array>();
function ranked(labels: readonly (string | null)[], descending: boolean): Uint32Array {
  const ranks = new Uint32Array(labels.length);
  const codes = labels.map((_label, index) => index);
  codes.sort((left, right) => compare(labels[left] ?? null, labels[right] ?? null, descending));
  for (const [rank, code] of codes.entries()) {
    ranks[code] = rank;
  }

  return ranks;
}

function labelRanks(labels: readonly (string | null)[], descending = false): Uint32Array {
  const cached = orders.get(labels);
  if (!descending && cached) {
    return cached;
  }
  const ranks = ranked(labels, descending);
  if (!descending) {
    orders.set(labels, ranks);
  }
  return ranks;
}
function numericOrder(rows: Uint32Array, column: Column, descending: boolean): Uint32Array {
  if (
    !DataType.isBool(column.field.type) &&
    column.numeric.wide.size === 0 &&
    radix(rows, column.numeric.numbers, descending)
  ) {
    return rows;
  }
  const read = column.accessor();
  rows.set(rows.toSorted((left, right) => compare(read(left), read(right), descending)));
  return rows;
}

function ordered(rows: Uint32Array, column: Column, descending: boolean): Uint32Array {
  if (DataType.isUtf8(column.field.type)) {
    const { ids, labels } = column.dictionary;
    const ranks = labelRanks(labels, descending);
    radix(
      rows,
      ids.map((code) => ranks[code] ?? 0),
      false,
    );
    return rows;
  }
  return numericOrder(rows, column, descending);
}

export { compare, ordered, labelRanks };
