/* What `vp run fixtures show` adds up: `--sum COLUMN`, a number column's exact total, by `sumPrecise`, over every row
 * or for each group of `--by`'s columns, largest first, and `--distinct COLUMN`, a column's values with how many rows
 * hold each, or each group's values; with the plain table every part of the task prints its rows in. */

import { sumPrecise } from "#numbers/sum.ts";

import { cellText, plain } from "./fixture-rows.ts";
import type { Column, Rows } from "./fixture-rows.ts";
import { TaskError } from "./task-error.ts";

/** The most groups or values listed. */
const mostGroups = 30;
/** The widest a line is. */
const width = 118;

/** What a sum or a list of values is asked of: the fixture's file, the column, and the columns to group by. */
interface Asked {
  readonly file: string;
  readonly column: string;
  readonly by: readonly string[];
}

const grouped = new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 });

/** `text` cut to `length` characters, with an ellipsis where it was cut. */
function cut(text: string, length: number): string {
  return text.length <= length ? text : `${text.slice(0, Math.max(0, length - 1))}…`;
}

/** Lines of a table: a heading row, then each row, each column as wide as its widest cell, numbers to the right. */
function tableLines(
  headings: readonly string[],
  rows: readonly (readonly string[])[],
  right: readonly boolean[],
): string[] {
  const widths = headings.map((heading, at) =>
    Math.max(heading.length, ...rows.map((row) => (row[at] ?? "").length)),
  );
  const line = (cells: readonly string[]): string =>
    `  ${cells
      .map((cell, at) =>
        right[at] === true ? cell.padStart(widths[at] ?? 0) : cell.padEnd(widths[at] ?? 0),
      )
      .join("  ")}`.trimEnd();
  return [line(headings), ...rows.map((row) => line(row))];
}

/** The column a flag names, as `{ flag: "sum", name: "market_value" }`, or the failure that lists the columns there
 * are. */
function columnNamed(read: Rows, file: string, wanted: { flag: string; name: string }): Column {
  const column = read.columns.find((one) => one.name === wanted.name);
  if (column === undefined) {
    throw new TaskError(
      `ERROR --${wanted.flag} ${wanted.name} names no column of ${file}: give one of ${read.columns.map((one) => one.name).join(", ")}.`,
    );
  }
  return column;
}

/** The `--by` columns, each named in the rows. */
function byColumns(read: Rows, asked: Asked): Column[] {
  return asked.by.map((name) => columnNamed(read, asked.file, { flag: "by", name }));
}

/** A table's row: a group's key, one cell for each `--by` column, then `cells`. */
function rowOf(key: readonly string[], cells: readonly string[]): string[] {
  return [...key, ...cells];
}

/** The rows in groups by the `by` columns' values, in the order each group first shows. */
function groupsOf(
  read: Rows,
  by: readonly Column[],
): Map<
  string,
  { readonly key: readonly string[]; readonly rows: Readonly<Record<string, unknown>>[] }
> {
  const groups = new Map<string, { key: string[]; rows: Readonly<Record<string, unknown>>[] }>();
  for (const row of read.rows) {
    const key = by.map((column) => cellText(row[column.name]));
    const id = JSON.stringify(key);
    const group = groups.get(id) ?? { key, rows: [] };
    group.rows.push(row);
    groups.set(id, group);
  }
  return groups;
}

/** The sum of a column over `rows`, its nulls left out. */
function sumOf(rows: readonly Readonly<Record<string, unknown>>[], column: Column): number {
  return sumPrecise(
    rows.flatMap((row) => {
      const value = plain(row[column.name]);
      return typeof value === "number" ? [value] : [];
    }),
  );
}

/** "and 12 more groups" after a list cut at `mostGroups`, or nothing. */
function moreLine(count: number, noun: string): string[] {
  return count > mostGroups ? [`  and ${String(count - mostGroups)} more ${noun}`] : [];
}

/** The number column `--sum` names, or the failure that names the number columns there are. */
function numberColumn(read: Rows, asked: Asked): Column {
  const sum = columnNamed(read, asked.file, { flag: "sum", name: asked.column });
  if (!sum.numeric) {
    const numbers = read.columns.filter((column) => column.numeric).map((column) => column.name);
    throw new TaskError(
      `ERROR --sum ${sum.name} names a column of ${sum.type}, which does not add up: give a number column of ${asked.file}, such as ${numbers.join(", ") || "none it has"}.`,
    );
  }
  return sum;
}

/** The lines of `sum` summed for each group of the `by` columns, largest first, then the total. */
function groupSumLines(read: Rows, sum: Column, by: readonly Column[]): string[] {
  const groups = [...groupsOf(read, by).values()]
    .map((group) => ({ key: group.key, rows: group.rows, total: sumOf(group.rows, sum) }))
    .toSorted((one, other) => other.total - one.total);
  const rows = groups
    .slice(0, mostGroups)
    .map((group) =>
      rowOf(group.key, [grouped.format(group.rows.length), grouped.format(group.total)]),
    );
  const total = rowOf(
    ["Total", ...by.slice(1).map(() => "")],
    [grouped.format(read.rows.length), grouped.format(sumOf(read.rows, sum))],
  );
  const groupWord = groups.length === 1 ? "group" : "groups";
  return [
    `${sum.name} summed by ${by.map((column) => column.name).join(", ")}, ${String(groups.length)} ${groupWord}, largest first:`,
    ...tableLines(
      [...by.map((column) => column.name), "rows", sum.name],
      [...rows, total],
      [...by.map(() => false), true, true],
    ),
    ...moreLine(groups.length, groupWord),
  ];
}

/** `--sum COLUMN [--by COLUMNS]`: the column's total, or its total for each group, largest first. */
function sumLines(read: Rows, asked: Asked): string[] {
  const sum = numberColumn(read, asked);
  const by = byColumns(read, asked);
  return by.length === 0
    ? [
        "",
        `${sum.name} summed over every row:`,
        `  ${grouped.format(sumOf(read.rows, sum))} in ${grouped.format(read.rows.length)} rows`,
      ]
    : ["", ...groupSumLines(read, sum, by)];
}

/** `--distinct COLUMN [--by COLUMNS]`: the column's values with how many rows hold each, most first, or each group's. */
function distinctLines(read: Rows, asked: Asked): string[] {
  const column = columnNamed(read, asked.file, { flag: "distinct", name: asked.column });
  const by = byColumns(read, asked);
  if (by.length > 0) {
    const groups = [...groupsOf(read, by).values()];
    const rows = groups.slice(0, mostGroups).map((group) => {
      const values = [...new Set(group.rows.map((row) => cellText(row[column.name])))];
      return rowOf(group.key, [cut(`${String(values.length)}: ${values.join(", ")}`, width / 2)]);
    });
    return [
      "",
      `The values of ${column.name} by ${by.map((one) => one.name).join(", ")}:`,
      ...tableLines([...by.map((one) => one.name), column.name], rows, []),
      ...moreLine(groups.length, "groups"),
    ];
  }
  const counts = Map.groupBy(read.rows, (row) => cellText(row[column.name]));
  const values = [...counts]
    .map(([value, rows]) => [value, rows.length] as const)
    .toSorted((one, other) => other[1] - one[1]);
  return [
    "",
    `${column.name}'s ${String(values.length)} values, most rows first:`,
    ...tableLines(
      [column.name, "rows"],
      values.slice(0, mostGroups).map(([value, count]) => [value, grouped.format(count)]),
      [column.numeric, true],
    ),
    ...moreLine(values.length, "values"),
  ];
}

export { cut, distinctLines, grouped, mostGroups, sumLines, tableLines, width };
