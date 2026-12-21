/* The rows of `<Chart>`'s small-data form made into an Arrow table, so a small chart needs no load of its own. Each
 * plotted column takes its type from its values: numbers become doubles, `YYYY-MM-DD` strings dates, ISO timestamps
 * times, other strings text, booleans booleans; null or absent is a missing value. Rows a chart cannot type, such as a
 * column of numbers and text, or a date that is no day, are the chart's own problem, shown in place of the plot, never
 * a throw. */

import {
  Bool,
  DateDay,
  Float64,
  Table,
  TimestampMillisecond,
  Utf8,
  tableToIPC,
  vectorFromArray,
} from "apache-arrow";
import type { Vector } from "apache-arrow";

import { timestampText } from "#format.ts";

/** A value of a small-data row's plotted column. */
type ChartValue = string | number | boolean | null;

/** A small-data row: an object of the page's, such as a row an API sent, of which the chart reads only the columns it
 * plots, each a number, text, a `YYYY-MM-DD` date, an ISO timestamp or a boolean, and null or absent where it has
 * none. */
type ChartRow = object;

/** What kind of values a column holds, which gives it its type in the table. */
type ColumnKind = "number" | "boolean" | "date" | "timestamp" | "text";

/** The rows made into a table: what makes its Arrow bytes, each column's kind, and each column's values in the rows'
 * order, as the engine keys groups by them; or, for rows a chart cannot draw, why, and no bytes. The bytes are made when the dataset loads them, and
 * move to the engine's worker as they are, rather than kept by the page and copied for each load. */
interface SmallTable {
  readonly bytes: (() => ArrayBuffer) | null;
  readonly problem: string | null;
  readonly kinds: Readonly<Record<string, ColumnKind>>;
  readonly values: Readonly<Record<string, readonly ChartValue[]>>;
}

/** A column made, with its values as the engine keys groups by them, or why it could not be. */
type Made =
  | {
      readonly kind: ColumnKind;
      readonly vector: Vector;
      readonly values: readonly ChartValue[];
    }
  | { readonly problem: string };

const isoDate = /^\d{4}-\d{2}-\d{2}$/u;
/** An ISO timestamp: a date and a time, to the minute or finer, and its offset from UTC, when it has one. */
const isoTime =
  /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?<offset>Z|[+-]\d{2}:?\d{2})?$/u;
/** The `YYYY-MM-DD` of an ISO timestamp. */
const dateLength = 10;
const microsPerMilli = 1000n;

/** What stands in the table's content for a value a chart cannot draw, such as a bigint or an object: text that
 * says what it was, which a column then reports as its problem. JSON could write none of these, or would throw. */
const unsupported = "parallax.unsupported";

/** A stand-in for a value a chart cannot draw, saying what it was. */
function refused(what: string): { readonly [unsupported]: string } {
  return { [unsupported]: what };
}

/** Whether `value` is a stand-in for a value a chart cannot draw. */
function isRefused(value: unknown): boolean {
  return typeof value === "object" && value !== null && Object.hasOwn(value, unsupported);
}

/** A `Date` as the `YYYY-MM-DD` of its day in UTC when it is a day's midnight there, else as its ISO timestamp's text,
 * as JSON writes it; an invalid one cannot be drawn. */
function dayOf(date: Date): unknown {
  if (Number.isNaN(date.getTime())) {
    return refused("the Date Invalid Date");
  }
  const text = date.toISOString();
  return text.endsWith("T00:00:00.000Z") ? text.slice(0, dateLength) : text;
}

/** An object's JSON, as a problem names it, or what it is when JSON cannot write it, as one that holds itself. */
function jsonOf(value: unknown): string {
  try {
    return JSON.stringify(value) ?? `a ${typeof value}`;
  } catch {
    return `a ${typeof value} JSON cannot write`;
  }
}

/** What an error says, for a problem that names it. */
function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** What an object's `toJSON` gives, as JSON writes it, or undefined for an object without one. */
function toJsonOf(value: object): { readonly value: unknown } | undefined {
  const method: unknown = Reflect.get(value, "toJSON");
  if (typeof method !== "function") {
    return undefined;
  }
  try {
    return { value: Reflect.apply(method, value, [""]) };
  } catch (error) {
    return { value: refused(`a value whose toJSON threw: ${messageOf(error)}`) };
  }
}

/** A value a chart can draw as it is, a `Date` as its day or timestamp, an object with `toJSON` as what that gives,
 * as JSON writes them, or a stand-in that says why it cannot be drawn: a bigint, a function, or another object. */
function drawable(value: unknown, viaJson = false): unknown {
  if (value instanceof Date) {
    return dayOf(value);
  }
  if (value === null || ["string", "number", "boolean"].includes(typeof value)) {
    return value;
  }
  if (typeof value === "bigint") {
    return refused(`the bigint ${String(value)}n`);
  }
  const json =
    !viaJson && typeof value === "object" && value !== null ? toJsonOf(value) : undefined;
  if (json !== undefined) {
    return isRefused(json.value) ? json.value : drawable(json.value, true);
  }
  // JSON writes nothing, which a row's place holds as null, where a `toJSON` gives undefined.
  return viaJson && value === undefined ? null : refused(jsonOf(value));
}

/** Whether `row` holds `name`, as its own property or one of its class's, a getter's included, but not as one every
 * object inherits, such as `constructor` or `toString`. */
function holds(row: object, name: string): boolean {
  let at: unknown = row;
  while (typeof at === "object" && at !== null && at !== Object.prototype) {
    if (Object.hasOwn(at, name)) {
      return true;
    }
    at = Object.getPrototypeOf(at);
  }
  return false;
}

/** A row's value of column `name`, read as the row's own property or its class's, a getter's included; null where it
 * has none, or a stand-in that says why it cannot be drawn, as for a getter that throws. */
function valueIn(row: object, name: string): unknown {
  let read: unknown = undefined;
  try {
    read = holds(row, name) ? Reflect.get(row, name) : undefined;
  } catch (error) {
    return refused(`a value whose getter threw: ${messageOf(error)}`);
  }
  const value = read === undefined ? null : drawable(read);
  return value === undefined || (typeof value === "number" && !Number.isFinite(value))
    ? null
    : value;
}

/**
 * The rows' columns `columns`, the x column first, as text: the same for rows of the same content, however often
 * the page builds them, so that the table is made and loaded again only when what it draws changes. Only those
 * columns are read.
 */
function tableContent(rows: readonly ChartRow[], columns: readonly string[]): string {
  return JSON.stringify([columns, columns.map((name) => rows.map((row) => valueIn(row, name)))]);
}

/** The places of a `YYYY-MM-DD` date's month and day. */
const monthAt = 5;
const dayAt = 8;

/** Midnight UTC of `text` written `YYYY-MM-DD`, in milliseconds, read from its digits; NaN for a day the calendar
 * lacks, such as `2026-02-30` or `2026-13-01`, which the calendar carries into the next month; undefined for text not
 * written so. */
function utcDay(text: string): number | undefined {
  if (!isoDate.test(text)) {
    return undefined;
  }
  const month = Number(text.slice(monthAt, dayAt - 1)) - 1;
  const day = Number(text.slice(dayAt, dateLength));
  // Set from the year's own digits, which `Date.UTC` would take as 1900's for a year below 100.
  const date = new Date(0);
  const time = date.setUTCFullYear(Number(text.slice(0, monthAt - 1)), month, day);
  return date.getUTCMonth() === month && date.getUTCDate() === day ? time : Number.NaN;
}

/** The kind of a value a column can hold, before text is told from dates, or null for any other. */
function kindOfValue(value: unknown): "number" | "boolean" | "string" | null {
  if (typeof value === "number") {
    return "number";
  }
  if (typeof value === "boolean") {
    return "boolean";
  }
  return typeof value === "string" ? "string" : null;
}

function isChartValue(value: unknown): value is ChartValue {
  return value === null || kindOfValue(value) !== null;
}

/** The time `text` names, written as an ISO timestamp, in milliseconds, as UTC's when it has no offset; NaN for one the
 * calendar or the clock lacks; undefined for text not written so. */
function isoMillis(text: string): number | undefined {
  const match = isoTime.exec(text);
  if (match === null) {
    return undefined;
  }
  const written = text.replace(" ", "T");
  return Number.isNaN(utcDay(text.slice(0, dateLength)))
    ? Number.NaN
    : Date.parse(match.groups?.["offset"] === undefined ? `${written}Z` : written);
}

/** Text read as days or times: each value's milliseconds, null for a missing one, or null for a column that holds text
 * of any other form. */
function readAs(
  texts: readonly (string | null)[],
  read: (text: string) => number | undefined,
): readonly (number | null)[] | null {
  const millis = texts.map((text) => (text === null ? null : read(text)));
  return millis.includes(undefined) ? null : millis.map((time) => time ?? null);
}

/** Why a column of dates or times cannot be drawn, for the first value that is none, or null. */
function notReal(
  name: string,
  texts: readonly (string | null)[],
  times: readonly (number | null)[],
): string | null {
  const bad = times.findIndex((time) => Number.isNaN(time));
  return bad === -1
    ? null
    : `Column ${name} holds ${JSON.stringify(texts[bad])} in row ${String(bad + 1)}`;
}

/** A column of ISO timestamps: instants when each has an offset from UTC, and wall-clock times when none has. */
function timeColumn(name: string, texts: readonly (string | null)[]): Made | null {
  const times = readAs(texts, isoMillis);
  const offsets = new Set(
    texts.flatMap((text) =>
      text === null ? [] : [isoTime.exec(text)?.groups?.["offset"] !== undefined],
    ),
  );
  if (times === null || offsets.size > 1) {
    return null;
  }
  const bad = notReal(name, texts, times);
  if (bad !== null) {
    return { problem: `${bad}, which is not a time: give its times as ISO timestamps` };
  }
  const zoned = offsets.has(true);
  return {
    kind: "timestamp",
    values: times.map((time) =>
      time === null ? null : timestampText(BigInt(time) * microsPerMilli, zoned),
    ),
    vector: vectorFromArray(times, new TimestampMillisecond(zoned ? "UTC" : null)),
  };
}

/** A column of text: dates when every value is written `YYYY-MM-DD`, and times when every one is an ISO timestamp,
 * each of which must then be real. */
function textColumn(name: string, values: readonly unknown[]): Made {
  const texts = values.map((value) => (typeof value === "string" ? value : null));
  const days = readAs(texts, utcDay);
  if (days === null) {
    return (
      timeColumn(name, texts) ?? {
        kind: "text",
        values: texts,
        vector: vectorFromArray(texts, new Utf8()),
      }
    );
  }
  const bad = notReal(name, texts, days);
  if (bad !== null) {
    return { problem: `${bad}, which is not a day: give its dates as YYYY-MM-DD` };
  }
  const dates = days.map((day) => (day === null ? null : new Date(day)));
  return { kind: "date", values: texts, vector: vectorFromArray(dates, new DateDay()) };
}

/** A column of numbers, booleans or text, as the one kind its values share. */
function typedColumn(
  name: string,
  kind: "number" | "boolean" | "string",
  values: readonly unknown[],
): Made {
  if (kind === "string") {
    return textColumn(name, values);
  }
  return {
    kind,
    values: values.filter((value) => isChartValue(value)),
    vector: vectorFromArray(values, kind === "boolean" ? new Bool() : new Float64()),
  };
}

/** A value as a problem names it: what a stand-in says it was, or its JSON. */
function described(value: unknown): string {
  const said: unknown =
    typeof value === "object" && value !== null ? Reflect.get(value, unsupported) : undefined;
  return typeof said === "string" ? said : JSON.stringify(value);
}

/** A column's values as an Arrow vector of the kind they share, or why they share none. */
function columnOf(name: string, values: readonly unknown[]): Made {
  const at = (index: number): string => `${described(values[index])} in row ${String(index + 1)}`;
  const kinds = values.map((value) => (value === null ? undefined : kindOfValue(value)));
  const odd = kinds.indexOf(null);
  if (odd !== -1) {
    return {
      problem: `Column ${name} holds ${at(odd)}: give a chart's columns numbers, text, YYYY-MM-DD dates, ISO timestamps or booleans, and null where a row has none`,
    };
  }
  const first = kinds.find((kind) => kind !== undefined) ?? "number";
  const other = kinds.findIndex((kind) => kind !== undefined && kind !== first);
  return other === -1
    ? typedColumn(name, first, values)
    : {
        problem: `Column ${name} mixes kinds of value, such as ${at(other)}: give each of a chart's columns one kind, and null where a row has none`,
      };
}

/** `tableContent`'s text read back: the columns' names, and each column's values. */
function parseContent(
  content: string,
): readonly [readonly string[], readonly (readonly unknown[])[]] {
  const parsed: unknown = JSON.parse(content);
  const parts: readonly unknown[] = Array.isArray(parsed) ? parsed : [];
  const [names, lists] = parts;
  const columns: readonly unknown[] = Array.isArray(names) ? names : [];
  const values: readonly unknown[] = Array.isArray(lists) ? lists : [];
  return [
    columns.filter((name) => typeof name === "string"),
    values.map((list): readonly unknown[] => (Array.isArray(list) ? list : [])),
  ];
}

/** The rows' columns, as `tableContent` writes them, made into a table: its Arrow IPC stream, or why the rows cannot
 * be drawn. */
function smallTable(content: string): SmallTable {
  const [columns, values] = parseContent(content);
  const made = columns.map((name, index) => [name, columnOf(name, values[index] ?? [])] as const);
  const failed = made.find(([, column]) => "problem" in column)?.[1];
  if (failed !== undefined && "problem" in failed) {
    return { bytes: null, kinds: {}, problem: failed.problem, values: {} };
  }
  const typed = made.flatMap(([name, column]) =>
    "vector" in column ? [[name, column] as const] : [],
  );
  const vectors = Object.fromEntries(typed.map(([name, { vector }]) => [name, vector]));
  return {
    bytes: () => new Uint8Array(tableToIPC(new Table(vectors), "stream")).buffer,
    kinds: Object.fromEntries(typed.map(([name, { kind }]) => [name, kind])),
    problem: null,
    values: Object.fromEntries(typed.map(([name, column]) => [name, column.values])),
  };
}

export { smallTable, tableContent };
export type { ChartRow, ChartValue, ColumnKind, SmallTable };
