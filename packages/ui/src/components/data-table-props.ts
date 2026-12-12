/* DataTable's props: what it shows and how, and the parts of its state an app may hold (data-table-control.ts). */

import type { RowData } from "@tanstack/react-table";
import type { ReactNode } from "react";

import type { DataTableColumn, DataTableRowAction } from "./data-table-columns.ts";
import type { DataTableStateProps } from "./data-table-control.ts";
import type { FilterDefinitions } from "./filter-definitions.ts";
import type { FilterRowsOptions } from "./filter-rows.ts";

/** The pages of rows an API sends a page at a time, as `usePageSearch` gives them with the API's total. */
interface DataTableServerPages {
  /** The page showing, from 1, as the API and the address count them; a page past the last shows no rows, and its
   * Previous button goes to the last. */
  readonly page: number;
  /** How many rows a page holds, as the app asks the API for them. */
  readonly pageSize: number;
  /** How many rows there are on every page, as the API answers, or `undefined` before its first answer. */
  readonly total: number | undefined;
  /** Hears the page, from 1, that the Previous or Next button asks for. */
  readonly onPageChange: (page: number) => void;
  /** Whether the rows are still the page before's, kept while this one loads, as a query's `isPlaceholderData` says:
   * the table is busy, and its status line says which rows are loading. No unless set. */
  readonly stale?: boolean | undefined;
  /** Exports all matching rows through the API. Without this, no export is offered. */
  readonly onExport?: (() => void) | undefined;
  /** Hears the page a Previous or Next button would go to as the pointer rests on it or the focus reaches it, before
   * it is pressed: fetch that page into the cache here, as with `queryClient.query`, so it shows at once. */
  readonly onPrefetch?: ((page: number) => void) | undefined;
}

interface TableBaseProps<
  TRow extends RowData,
  TFilters extends FilterDefinitions = FilterDefinitions,
  TColumnId extends string = string,
> extends DataTableStateProps<TRow, TColumnId> {
  /** The table's name, for assistive technology and the filter, and its CSV file's unless `exportName` is set. */
  readonly label: string;
  /** The columns, in order: each one's `id`, `header` and `value`, and `cell` when its value's text is not enough.
   * Their ids, written in place, type the ids a sort or a hidden column may name. */
  readonly columns: readonly DataTableColumn<TRow, TColumnId>[];
  /** The rows, or `undefined` while there are none yet, as a query's `data` is before it loads, which shows the
   * loading rows unless `loading` is false or there is an `error`. */
  readonly data: readonly TRow[] | undefined;
  /** A row's stable id, such as its CUSIP or trade id, which keeps it selected as the rows sort and change. */
  readonly getRowId: (row: TRow) => string;
  /** A row's name, for its checkbox and its actions button; its first column's value unless set. */
  readonly rowLabel?: ((row: TRow) => string) | undefined;
  /** A row's actions, listed in a menu at the row's end, asked for when the row's menu opens. */
  readonly rowActions?: ((row: TRow) => readonly DataTableRowAction[]) | undefined;
  /** Hears a click on a row, but not on a link, button or checkbox in it: a pointer's shortcut, so keep a link or an
   * action in the row for the keyboard. */
  readonly onRowClick?: ((row: TRow) => void) | undefined;
  /** Hears Enter on a focused row (or falls back to `onRowClick` / `rowHref`). */
  readonly onRowActivate?: ((row: TRow) => void) | undefined;
  /** Returns a URL for the row, rendering a native `<a href>` in its first non-custom column so Ctrl+click, middle-click and
   * right-click "Open in new tab" work as real links. */
  readonly rowHref?: ((row: TRow) => string | undefined) | undefined;
  /** Adds a checkbox to each row and the heading, and the button that copies the selection; no unless set. */
  readonly selectable?: boolean | undefined;
  /** What can be done to every selected row at once, such as approving them, as buttons in the toolbar beside the
   * count while any row is selected, gone once none is. Given the selected rows the filters keep, on every page, in
   * the table's order, and their ids. Needs `selectable`. */
  readonly selectionActions?:
    | ((rows: readonly TRow[], ids: readonly string[]) => readonly DataTableRowAction[])
    | undefined;
  /** A FilterBar's filters, the values `useFilters` gives and how each reads its field, as `filterRows` takes them:
   * the table shows the rows they keep, and keeps the selection of rows they hide. */
  readonly filterBy?: FilterRowsOptions<TRow, TFilters> | undefined;
  /** Whether the toolbar has the text filter; yes unless set, or no with `serverPages`. */
  readonly filterable?: boolean | undefined;
  /** Whether the toolbar has the CSV export; yes unless set, or no with `serverPages`. */
  readonly exportable?: boolean | undefined;
  /** The CSV file's name, without `.csv`; the label unless set. */
  readonly exportName?: string | undefined;
  /** Rows a page; 50 unless set. A table of more rows than a page, or with a page size set, shows its pages. A table
   * of `serverPages` takes theirs. */
  readonly pageSize?: number | undefined;
  /** The API's pages, for rows it sends a page at a time: `data` is the page showing, its status line says which of
   * every row they are, as "Rows 51–100 of 1,240", and its Previous and Next buttons ask for the pages beside it. The
   * table then pages, sorts, filters and exports nothing itself, since it holds one page: a sort or a filter goes to
   * the API. Selection covers the current page. Use serverPages.onExport for all matching rows. */
  readonly serverPages?: DataTableServerPages | undefined;
  /** The most rows the table draws; 2,000 unless set. Past it the table shows an error in their place. */
  readonly rowCap?: number | undefined;
  /** Shows placeholder rows in place of the rows, as while a query is pending; while `data` is `undefined` and there
   * is no `error` unless set. */
  readonly loading?: boolean | undefined;
  /** An error to show over the table, such as a query's `error`, as `ErrorAlert` shows it. */
  readonly error?: unknown;
  /** Adds "Try again" to the error, such as a query's `refetch`. */
  readonly onRetry?: (() => void) | undefined;
  /** What the table says when it has no rows; "No rows to show." unless set. */
  readonly empty?: ReactNode;
  /** Sets the table in a frame of its own, a card's surface and edge round its toolbar, rows and pages; yes unless
   * set. Give a table inside a Card `false`. */
  readonly framed?: boolean | undefined;
  /** The rows' height: `condensed` for a long list read at a glance, `default`, or `relaxed` for rows that hold
   * controls.
   * @default "default" */
  readonly density?: "condensed" | "default" | "relaxed" | undefined;
  /** Sets every other row on the page's background, so a wide row reads across; no unless set. */
  readonly striped?: boolean | undefined;
  /** Places the table, as with `mt-4`. Given a height, as with `h-96` or in a Page that fills the window, its rows
   * scroll under a header that stays in view; its look is fixed. */
  readonly className?: string | undefined;
}

/** Server paging owns the entire result set. Local operations on just the visible page are misleading. */
type DataTableProps<
  TRow extends RowData,
  TFilters extends FilterDefinitions = FilterDefinitions,
  TColumnId extends string = string,
> = TableBaseProps<TRow, TFilters, TColumnId> &
  (
    | { readonly serverPages?: undefined }
    | {
        readonly serverPages: DataTableServerPages;
        readonly filterable?: false;
        readonly exportable?: false;
        readonly filterBy?: never;
        readonly filter?: never;
        readonly defaultFilter?: never;
        readonly onFilterChange?: never;
        readonly sorting?: never;
        readonly defaultSorting?: never;
        readonly onSortingChange?: never;
        readonly page?: never;
        readonly defaultPage?: never;
        readonly pageSize?: never;
        readonly onPageChange?: never;
      }
  );

export type { DataTableProps, DataTableServerPages };
