/* What DataTable gives TanStack besides its state's parts: the columns as TanStack's definitions and its text filter,
 * and the sort and hidden columns as TanStack holds them. Each keeps its identity while what it is made from does:
 * TanStack compares its state by identity, so a sort made afresh each render would sort every row again, and a key or
 * a checkbox at the row cap would sort 2,000 rows. */

import type {
  ColumnDef,
  ColumnVisibilityState,
  RowData,
  SortingState,
} from "@tanstack/react-table";
import { useMemo } from "react";

import { cellOf, compareCells } from "./data-table-columns.ts";
import type { DataTableColumn, DataTableSort } from "./data-table-columns.ts";
import { textMatcher } from "./data-table-search.ts";
import type { DataTableFeatures } from "./data-table-state.ts";

/** The app's columns as TanStack's: each reads its value as DataTable sorts it, sorts by `sortBy`'s rules, unless
 * the table sorts nothing, and puts missing values last whichever way it sorts. */
function columnDefsFor<TRow extends RowData>(
  columns: readonly DataTableColumn<TRow>[],
  sortable: boolean,
): ColumnDef<DataTableFeatures, TRow>[] {
  return columns.map((column) => ({
    accessorFn: (row: TRow) => cellOf(column, row),
    enableHiding: column.hideable !== false,
    enableSorting: sortable && column.sortable !== false,
    header: column.header,
    id: column.id,
    sortFn: (left, right, id) =>
      compareCells(
        left.getValue(id),
        right.getValue(id),
        column.variant !== "numeric" && column.identifier === true,
      ),
    sortUndefined: "last",
  }));
}

/** What useDataTable works out from its props and state for TanStack, each the same object while what it is made from
 * is: TanStack compares its state by identity, so a sort made afresh each render would sort every row again. */
interface Derived<TRow extends RowData> {
  readonly columnDefs: ColumnDef<DataTableFeatures, TRow>[];
  readonly matches: (row: TRow, id: string, filter: unknown) => boolean;
  readonly sorting: SortingState;
  readonly columnVisibility: ColumnVisibilityState;
}

/** The sort as TanStack holds it, each column's direction written out. */
function sortingOf<TColumnId extends string>(
  sorts: readonly DataTableSort<TColumnId>[],
): SortingState {
  return sorts.map(({ id, desc = false }) => ({ desc, id }));
}

/** The hidden columns as TanStack's visibility. */
function visibilityOf(hidden: readonly string[]): ColumnVisibilityState {
  return Object.fromEntries(hidden.map((id) => [id, false]));
}

/** What TanStack is given besides the state's parts, each made again only when what it is made from changes. */
function useDerived<TRow extends RowData, TColumnId extends string>(
  columns: readonly DataTableColumn<TRow, TColumnId>[],
  sortable: boolean,
  {
    sorts,
    hidden,
  }: { readonly sorts: readonly DataTableSort<TColumnId>[]; readonly hidden: readonly TColumnId[] },
): Derived<TRow> {
  const columnDefs = useMemo(() => columnDefsFor(columns, sortable), [columns, sortable]);
  const matches = useMemo(() => textMatcher(columns), [columns]);
  const sorting = useMemo(() => sortingOf(sorts), [sorts]);
  const columnVisibility = useMemo(() => visibilityOf(hidden), [hidden]);
  return { columnDefs, columnVisibility, matches, sorting };
}

export { useDerived };
export type { Derived };
