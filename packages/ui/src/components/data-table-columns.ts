/* DataTable's columns: what an app declares for each, and how DataTable turns that into TanStack Table's column
 * definitions, sorts and searches by it, and writes it into CSV and TSV.
 *
 * A column's `value` is the one source for the cell's sort, the copy and the export; its `cell` only draws it, and its
 * `text` is what the filter matches, the text the cell shows. A numeric column's value is a double, as an API sends it,
 * so it sorts by value and exports as a number that no spreadsheet reads as a formula. */

import type { ReactNode } from "react";

import type { DisplayFormat } from "#format/display-format.ts";
import type { Cell, Column } from "#utils/export.ts";
import { compareIdentifiers, compareValues, isMissing } from "#utils/sort.ts";

import { formattedText } from "./formatted-text.ts";
import type { NumericValue } from "./num-text.ts";

/** What every column declares. `TId` is its id's type, which a table infers from its columns, so a sort or a hidden
 * column names only a column the table has. */
interface DataTableColumnBase<TRow, TId extends string = string> {
  /** The column's key in the table's sort, visibility and filter, unique among its columns. */
  readonly id: TId;
  /** The heading, which also heads the column in a copy or an export. */
  readonly header: string;
  /** What the cell shows, such as a link or `<Money value={row.price} />`; the value's text unless set. */
  readonly cell?: ((row: TRow) => ReactNode) | undefined;
  /** The text the cell shows, which the filter matches, for a `cell` that shows other text than the value's, as
   * `Buy` for `B`; a numeric column's value by its `format`, and any other column's value as text, unless set. */
  readonly text?: ((row: TRow) => string) | undefined;
  /** The column's width in CSS pixels, or its content's where that is wider; its content's unless set. */
  readonly width?: number | undefined;
  /** Whether the column sorts when its heading is pressed; yes unless set. */
  readonly sortable?: boolean | undefined;
  /** Whether the columns menu can hide it; yes unless set. */
  readonly hideable?: boolean | undefined;
  /** Whether the text filter searches its values; yes unless set. */
  readonly filterable?: boolean | undefined;
}

/** A column of text, or of anything but numbers. */
interface DataTableTextColumn<TRow, TId extends string = string> extends DataTableColumnBase<
  TRow,
  TId
> {
  readonly variant?: "default" | undefined;
  readonly value: (row: TRow) => Cell;
  /** Whether its text is an identifier, such as a CUSIP or an ISIN, which sorts by code point, `037833100` before
   * `912828XB1`; text sorts as people read it, its runs of digits as numbers, unless set. */
  readonly identifier?: boolean | undefined;
}

/** A column of numbers, aligned right in tabular figures, as Table's `variant="numeric"` cells are. */
interface DataTableNumericColumn<TRow, TId extends string = string> extends DataTableColumnBase<
  TRow,
  TId
> {
  readonly variant: "numeric";
  /** The number, a double as the API sends it. */
  readonly value: (row: TRow) => NumericValue;
  /** The display format the API declares for it, such as `displayFormats.CouponRow.interest` from the generated
   * client, which the cell shows it by unless the column draws its own `cell`. */
  readonly format?: DisplayFormat | undefined;
  /** Show the number's sign, as `<Formatted signed />` does, for a change such as a day's P&L: a plus sign before a
   * gain, in the theme's `gain` colour, and a loss in `loss`; zero, once rounded, takes neither. The filter matches
   * the sign too. */
  readonly signed?: boolean | undefined;
}

/** One of a DataTable's columns: `{ id, header, value }`, with `variant: "numeric"` for numbers. `TId` is its id's
 * type, `string` unless the table infers the ids its columns are written with. */
type DataTableColumn<TRow, TId extends string = string> =
  | DataTableTextColumn<TRow, TId>
  | DataTableNumericColumn<TRow, TId>;

/** An action on one row, listed in the row's actions menu, or on every selected row, a button in the toolbar while
 * any is selected (`selectionActions`). */
interface DataTableRowAction {
  readonly label: string;
  readonly onSelect: () => void;
  /** `destructive` for one that deletes or cannot be undone. */
  readonly variant?: "default" | "destructive" | undefined;
  readonly disabled?: boolean | undefined;
}

/** A column a table sorts by, as `defaultSorting` lists them: ascending unless `desc`. `TId` is the table's column
 * ids, so a sort names only a column the table has. */
interface DataTableSort<TId extends string = string> {
  readonly id: TId;
  readonly desc?: boolean | undefined;
}

/** The row cap unless a table sets its own: past it, a table's rows are too many to draw into the page. */
const defaultRowCap = 2000;

/** Rows a page unless a table sets its own: a page draws quickly on a Citrix desktop's CPU even at the row cap. */
const defaultPageSize = 50;

/** A value as DataTable sorts, searches and exports it: missing values as `undefined`, which sort last either way. */
type SortableCell = string | number | bigint | boolean | undefined;

/** A numeric column's value; NaN and a missing value sort last. */
function numericCell(value: NumericValue): SortableCell {
  return value === null || value === undefined || isMissing(value) ? undefined : value;
}

/** A text column's value. */
function textCell(value: Cell): SortableCell {
  return value === null || value === undefined || isMissing(value) ? undefined : value;
}

/** The column's value for a row, ready to sort, search and export. */
function cellOf<TRow>(column: DataTableColumn<TRow>, row: TRow): SortableCell {
  return column.variant === "numeric"
    ? numericCell(column.value(row))
    : textCell(column.value(row));
}

/** A value as text, as the filter searches it and as a row is named. */
function cellText(value: unknown): string {
  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }
  if (typeof value === "string") {
    return value;
  }
  return typeof value === "number" || typeof value === "bigint" ? String(value) : "";
}

/** The text a column's cell shows for a row, as the filter matches it: the column's `text`, a number by its format,
 * or the value's text. */
function shownText<TRow>(column: DataTableColumn<TRow>, row: TRow): string {
  if (column.text !== undefined) {
    return column.text(row);
  }
  return column.variant === "numeric"
    ? formattedText(column.value(row), column.format, column.signed)
    : cellText(cellOf(column, row));
}

/** Two values in ascending order, by `sortBy`'s rules: numbers by value, text as people read it, or, in a column whose
 * text is an `identifier`, by code point, with missing values last either way. */
function compareCells(left: unknown, right: unknown, identifier = false): number {
  if (identifier && typeof left === "string" && typeof right === "string") {
    return compareIdentifiers(left, right);
  }
  return compareValues(left, right);
}

/** The columns as toCsv and toTsv take them, each value read as DataTable sorts it. */
function exportColumns<TRow>(columns: readonly DataTableColumn<TRow>[]): Column<TRow>[] {
  return columns.map((column) => ({
    header: column.header,
    value: (row: TRow) => cellOf(column, row),
  }));
}

/** The sort, each column named by its heading, as the footer says it. */
function sortedByOf(
  sorting: readonly { readonly id: string; readonly desc: boolean }[],
  columns: readonly { readonly id: string; readonly header: string }[],
): { readonly header: string; readonly desc: boolean }[] {
  return sorting.flatMap(({ id, desc }) => {
    const column = columns.find((each) => each.id === id);
    return column === undefined ? [] : [{ desc, header: column.header }];
  });
}

export {
  cellOf,
  cellText,
  compareCells,
  defaultPageSize,
  defaultRowCap,
  exportColumns,
  shownText,
  sortedByOf,
};
export type {
  DataTableColumn,
  DataTableNumericColumn,
  DataTableRowAction,
  DataTableSort,
  DataTableTextColumn,
  SortableCell,
};
