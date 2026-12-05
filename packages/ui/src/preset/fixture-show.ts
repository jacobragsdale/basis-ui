/* `vp run fixtures show NAME`: what a fixture's body holds, so an agent knows what a page on it should show without a
 * script of its own to decode it:
 *
 *   vp run fixtures show positions.json                              its columns and types, its row count, its first rows
 *   vp run fixtures show positions.json --sum market_value --by desk   a column summed for each group, largest first
 *   vp run fixtures show positions.json --distinct sector             a column's values, with how many rows hold each
 *
 * NAME is a fixture's file in `fixtures/`, with or without `.json`, its path from the app's root, or its operation's
 * id. An Arrow body, from `body_base64` or `body_file`, is decoded with apache-arrow; a JSON body that is a list of
 * objects, or an object holding one such list, as a page of results, reads the same way; any other body is printed as
 * JSON, cut short. `--by` takes several columns, comma-separated, and with `--distinct`, lists each group's values. A
 * sum is exact, by `sumPrecise`. fixture-rows.ts reads the body and fixture-sums.ts adds it up. Every failure is
 * one ERROR line ending in its fix. */

import type { LoadedFixture } from "#fixtures/record.ts";

import { readFixtures } from "./fixture-files.ts";
import { cellText, rowsOf } from "./fixture-rows.ts";
import type { Column, Rows } from "./fixture-rows.ts";
import {
  cut,
  distinctLines,
  grouped,
  mostGroups,
  sumLines,
  tableLines,
  width,
} from "./fixture-sums.ts";
import { readArgs } from "./task-args.ts";
import type { TaskSpec } from "./task-args.ts";
import { TaskError } from "./task-error.ts";

const usage =
  "run vp run fixtures show NAME, a fixture's file in fixtures/ or its operation's id, with --sum COLUMN to add a column, --by COLUMN[,COLUMN] to group the rows, --distinct COLUMN for a column's values and --rows N for more of the first rows";

const spec: TaskSpec = {
  flags: {
    by: { missing: `ERROR --by needs the columns to group by: ${usage}.`, value: true },
    distinct: { missing: `ERROR --distinct needs a column: ${usage}.`, value: true },
    rows: { missing: `ERROR --rows needs how many rows to show: ${usage}.`, value: true },
    sum: { missing: `ERROR --sum needs the column to add: ${usage}.`, value: true },
  },
  most: 1,
  task: "vp run fixtures show",
  usage,
};

/** How many of the first rows show unless `--rows` says, and the most it may say. */
const firstRows = 5;
const mostRows = 50;
/** The widest a cell of the first rows is. */
const cellWidth = 24;
/** The most lines a body that is no list of rows prints. */
const mostBodyLines = 30;

interface ShowArgs {
  readonly name: string;
  readonly sum: string | undefined;
  readonly by: readonly string[];
  readonly distinct: string | undefined;
  readonly rows: number;
}

function argsOf(args: readonly string[]): ShowArgs {
  const read = readArgs(args, spec);
  const [name] = read.positionals;
  if (name === undefined) {
    throw new TaskError(
      `ERROR vp run fixtures show needs a fixture: ${usage}, such as vp run fixtures show positions.json.`,
    );
  }
  const rows = Number(read.values("rows").at(-1) ?? String(firstRows));
  if (!Number.isInteger(rows) || rows < 0 || rows > mostRows) {
    throw new TaskError(
      `ERROR --rows takes a whole number from 0 to ${String(mostRows)}: ${usage}.`,
    );
  }
  const by = read
    .values("by")
    .flatMap((value) => value.split(","))
    .map((column) => column.trim())
    .filter((column) => column !== "");
  return {
    by,
    distinct: read.values("distinct").at(-1),
    name,
    rows,
    sum: read.values("sum").at(-1),
  };
}

/** The failure of a NAME that names no one fixture: the files that answer its operation, or the files there are. */
function notFound(
  name: string,
  fixtures: readonly LoadedFixture[],
  byOperation: readonly LoadedFixture[],
): TaskError {
  if (byOperation.length > 1) {
    return new TaskError(
      `ERROR ${String(byOperation.length)} fixtures answer ${name}: name one by its file, such as vp run fixtures show ${byOperation.map((fixture) => fixture.file).join(" or ")}.`,
    );
  }
  const names = fixtures.map((fixture) => fixture.file.replace(/^fixtures\//u, ""));
  return new TaskError(
    `ERROR vp run fixtures show found no fixture ${name}: name a file in fixtures/ or an operation's id, ${names.length === 0 ? "and fixtures/ holds none: write one with vp run fixtures new OPERATION" : `such as ${names.slice(0, mostGroups).join(", ")}`}.`,
  );
}

/** The fixtures that answer the operation `id`: those committed in `fixtures/`, else the records in `.fixtures/`. */
function answering(
  id: string,
  {
    fixtures,
    records,
  }: { readonly fixtures: readonly LoadedFixture[]; readonly records: readonly LoadedFixture[] },
): readonly LoadedFixture[] {
  const committed = fixtures.filter((fixture) => fixture.record.operation_id === id);
  return committed.length > 0
    ? committed
    : records.filter((fixture) => fixture.record.operation_id === id);
}

/** The fixture `name` names: by its path, its file in `fixtures/`, with or without `.json`, or its operation's id, the
 * committed fixtures before the records. */
function fixtureNamed(root: string, name: string): LoadedFixture {
  const { fixtures, records } = readFixtures(root);
  const file = name.endsWith(".json") ? name : `${name}.json`;
  const byFile = [...fixtures, ...records].find(
    (fixture) =>
      fixture.file === name ||
      fixture.file === `fixtures/${file}` ||
      fixture.file === `.fixtures/${file}`,
  );
  const byOperation = answering(name, { fixtures, records });
  const found = byFile ?? (byOperation.length === 1 ? byOperation[0] : undefined);
  if (found === undefined) {
    throw notFound(name, fixtures, byOperation);
  }
  return found;
}

/** The columns of the first rows that fit in a line, and the names of those left out. */
function fitting(read: Rows, rows: number): { shown: Column[]; left: string[] } {
  const shown: Column[] = [];
  let used = 2;
  for (const column of read.columns) {
    const cells = read.rows.slice(0, rows).map((row) => cut(cellText(row[column.name]), cellWidth));
    const columnWidth = Math.max(column.name.length, ...cells.map((cell) => cell.length)) + 2;
    if (used + columnWidth > width && shown.length > 0) {
      break;
    }
    shown.push(column);
    used += columnWidth;
  }
  return { left: read.columns.slice(shown.length).map((column) => column.name), shown };
}

function firstRowsLines(read: Rows, rows: number): string[] {
  if (rows === 0 || read.rows.length === 0) {
    return [];
  }
  const { shown, left } = fitting(read, rows);
  const cells = read.rows
    .slice(0, rows)
    .map((row) => shown.map((column) => cut(cellText(row[column.name]), cellWidth)));
  return [
    "",
    rows === 1 || read.rows.length === 1
      ? "The first row:"
      : `The first ${String(Math.min(rows, read.rows.length))} rows:`,
    ...tableLines(
      shown.map((column) => column.name),
      cells,
      shown.map((column) => column.numeric),
    ),
    ...(left.length === 0
      ? []
      : [cut(`  and ${left.join(", ")}, which --by or --distinct shows`, width)]),
  ];
}

/** What the rows hold: the columns, the count, the first rows, and a sum or the distinct values when asked. */
function rowsText(read: Rows, args: ShowArgs, file: string): string[] {
  const nameWidth = Math.max(...read.columns.map((column) => column.name.length));
  return [
    "Columns:",
    ...read.columns.map((column) => `  ${column.name.padEnd(nameWidth)}  ${column.type}`),
    ...firstRowsLines(read, args.rows),
    ...(args.sum === undefined ? [] : sumLines(read, { by: args.by, column: args.sum, file })),
    ...(args.distinct === undefined
      ? []
      : distinctLines(read, { by: args.by, column: args.distinct, file })),
  ];
}

/** The line that says what the fixture answers: its request, its status, and how many rows. */
function headLine(fixture: LoadedFixture, read: Rows | undefined): string {
  const { request, response } = fixture.record;
  const query = new URLSearchParams(
    Object.entries(request.query ?? {}).flatMap(([key, values]) =>
      values.map((value): [string, string] => [key, value]),
    ),
  ).toString();
  const asked = `${request.method} ${request.path}${query === "" ? "" : `?${query}`}`;
  const shape =
    read === undefined
      ? ""
      : `: ${read.source}, ${grouped.format(read.rows.length)} rows of ${String(read.columns.length)} columns`;
  return `${fixture.file} answers ${asked} with ${String(response.status)}${shape}.`;
}

/** A body that is no list of rows, as JSON, cut to `mostBodyLines` lines. */
function bodyLines(fixture: LoadedFixture): string[] {
  const { response } = fixture.record;
  if (!("body" in response)) {
    return ["", "It has no body."];
  }
  const lines = JSON.stringify(response.body, undefined, 2).split("\n");
  return [
    "",
    ...lines.slice(0, mostBodyLines).map((line) => cut(line, width)),
    ...(lines.length > mostBodyLines
      ? [`and ${String(lines.length - mostBodyLines)} more lines`]
      : []),
  ];
}

/** `vp run fixtures show NAME [--sum COLUMN] [--by COLUMNS] [--distinct COLUMN] [--rows N]`. */
async function showFixture(root: string, args: readonly string[]): Promise<string> {
  const asked = argsOf(args);
  const fixture = fixtureNamed(root, asked.name);
  const read = await rowsOf(root, fixture);
  if (read === undefined && (asked.sum ?? asked.distinct) !== undefined) {
    throw new TaskError(
      `ERROR ${fixture.file}'s body is no list of rows, so it has no column to add or list: show it without --sum and --distinct.`,
    );
  }
  return [
    headLine(fixture, read),
    ...(read === undefined ? bodyLines(fixture) : ["", ...rowsText(read, asked, fixture.file)]),
  ].join("\n");
}

export { showFixture };
