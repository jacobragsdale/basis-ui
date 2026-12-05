/* A fixture's body read as rows, for `vp run fixtures show`: an Arrow stream, from `body_base64` or `body_file`,
 * decoded with apache-arrow, or a JSON list of objects, or the one such list an object holds, as a page of results'
 * `data`. Any other body has no rows. */

import { readFileSync } from "node:fs";
import path from "node:path";

import { arrowStream } from "#api/fetch.ts";
import { bodyFileOf } from "#fixtures/record.ts";
import type { LoadedFixture } from "#fixtures/record.ts";

import { TaskError } from "./task-error.ts";

/** A column: its name and its type, as Arrow names it or as the JSON's first value is. */
interface Column {
  readonly name: string;
  readonly type: string;
  readonly numeric: boolean;
}

/** A body read as rows. */
interface Rows {
  /** What the rows are, as "an Arrow stream" or "body.data, a JSON list". */
  readonly source: string;
  readonly columns: readonly Column[];
  readonly rows: readonly Readonly<Record<string, unknown>>[];
}

/** A value as the rows hold it, for a cell, a group or a sum: a `bigint` as a number, a date as its ISO text. */
function plain(value: unknown): unknown {
  if (typeof value === "bigint") {
    return Number(value);
  }
  return value instanceof Date ? value.toISOString().replace(/T00:00:00\.000Z$/u, "") : value;
}

/** The rows of an Arrow stream's bytes. apache-arrow is imported here, by the one task that reads it, rather than with
 * the task modules tasks.ts imports up front, which would add its 50 ms to every task's start. */
async function arrowRows(bytes: Uint8Array, source: string): Promise<Rows> {
  const { tableFromIPC } = await import("apache-arrow");
  const table = tableFromIPC(bytes);
  const { fields } = table.schema;
  const columns = fields.map((field) => {
    const type = String(field.type);
    return {
      name: field.name,
      numeric: /^(?:u?int\d*|float\d*|decimal)/iu.test(type),
      type,
    };
  });
  const vectors = fields.map((field) => table.getChild(field.name));
  const rows = Array.from({ length: table.numRows }, (_unused, index) =>
    Object.fromEntries(fields.map((field, at) => [field.name, plain(vectors[at]?.get(index))])),
  );
  return { columns, rows, source };
}

/** Whether `value` is a list of objects, as JSON rows are. */
function isRowList(value: unknown): value is readonly Readonly<Record<string, unknown>>[] {
  return (
    Array.isArray(value) &&
    value.every((item) => typeof item === "object" && item !== null && !Array.isArray(item))
  );
}

/** A JSON value's type, as the columns list it. */
function jsonType(value: unknown): string {
  if (value === null || value === undefined) {
    return "null";
  }
  return Array.isArray(value) ? "array" : typeof value;
}

/** The rows of a JSON list, each key a column, typed by its first value that is not null. */
function jsonRows(list: readonly Readonly<Record<string, unknown>>[], source: string): Rows {
  const names = [...new Set(list.flatMap((row) => Object.keys(row)))];
  const columns = names.map((name) => {
    const type = jsonType(
      list.map((row) => row[name]).find((value) => value !== null && value !== undefined),
    );
    return { name, numeric: type === "number", type };
  });
  return { columns, rows: list, source };
}

/** The list of rows a JSON body is, or holds as its one list of objects, as a page of results' `data`. */
function rowsOfJson(body: unknown): Rows | undefined {
  if (isRowList(body)) {
    return jsonRows(body, "a JSON list");
  }
  if (typeof body !== "object" || body === null) {
    return undefined;
  }
  const lists = Object.entries(body).filter(([, value]) => isRowList(value) && value.length > 0);
  const [only] = lists;
  return lists.length === 1 && only !== undefined && isRowList(only[1])
    ? jsonRows(only[1], `body.${only[0]}, a JSON list`)
    : undefined;
}

/** The bytes of a fixture's Arrow body, from `body_base64` or its `body_file`. */
function arrowBytes(root: string, fixture: LoadedFixture): Uint8Array {
  const { response } = fixture.record;
  if ("body_base64" in response) {
    return Buffer.from(response.body_base64, "base64");
  }
  const file = bodyFileOf(fixture) ?? "";
  try {
    return readFileSync(path.join(root, file));
  } catch {
    throw new TaskError(
      `ERROR ${fixture.file}: its body_file names ${file}, which does not exist: write it, as the app's own task for its data says, or correct body_file.`,
    );
  }
}

/** A cell as the rows print it: a number as JavaScript writes it, so an id reads as it is and a value whole, where a
 * sum is grouped by thousands to be read at a glance. */
function cellText(value: unknown): string {
  const shown = plain(value);
  if (typeof shown === "number") {
    return String(shown);
  }
  if (typeof shown === "string") {
    return shown;
  }
  return shown === undefined ? "" : JSON.stringify(shown);
}

/** The fixture's body as rows: an Arrow stream's, or a JSON list's; `undefined` for any other body. */
async function rowsOf(root: string, fixture: LoadedFixture): Promise<Rows | undefined> {
  const { response } = fixture.record;
  if ("media_type" in response && response.media_type === arrowStream && !("body" in response)) {
    return arrowRows(arrowBytes(root, fixture), "an Arrow stream");
  }
  return "body" in response ? rowsOfJson(response.body) : undefined;
}

export { cellText, plain, rowsOf };
export type { Column, Rows };
