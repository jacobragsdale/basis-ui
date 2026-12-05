/* DataTable: a table on TanStack Table v9 for small data whose cells hold links and buttons, drawn as DOM rows on
 * Table's parts. It sorts by one column or, with Shift, several; filters by the text its cells show; hides and shows
 * columns; selects rows, one at a time, a range with Shift, or all the filter shows; lists each row's actions; shows
 * 50 rows a page unless told otherwise; and copies the selection as TSV and exports the rows as CSV, through
 * `@basis/ui/utils`' writers, which keep a cell from running as a formula. The sort, the filter, the columns hidden,
 * the page and the selection are the table's own, or the app's when it passes them, each with its change; a
 * FilterBar's values narrow the rows through `filterBy`. It sits in a frame of its own, a card's surface with an edge,
 * holding its toolbar, its rows under a heading row that stays in view, and a status line of the rows it shows, with its
 * pages when it pages, unless `framed` is false, for a table already inside a card; `density` sets its rows' height
 * and `striped` bands them. Rows the API sends a page at a time are given with `serverPages`, the API's page and total
 * (data-table-pagination.tsx): the table then shows them all, counts by the total and asks the app for the pages
 * beside, sorting, filtering and exporting nothing of its one page. The status line says each filter, sort and page to a screen reader, and the rows scroll
 * with a padding of the heading row's height, so a row the focus moves to is never under it.
 *
 * It is for small data. Past its row cap, 2,000 rows unless the table sets its own, it draws nothing and shows one
 * error that sends the data to parallax's `<Grid>`, which draws only the rows on screen. At the cap, a page, a key in
 * the filter and a change of mode each take under 200 ms of the main thread with the CPU slowed four times, as the
 * gallery's main-thread test holds it: the rows are memoised, the filter waits for typing to pause, a row's checkbox is
 * the browser's own and its menu is made when it opens.
 *
 *   <DataTable
 *     label="Positions"
 *     data={positions.data?.data}
 *     columns={[
 *       { id: "cusip", header: "CUSIP", value: (row) => row.cusip },
 *       { id: "par", header: "Par", variant: "numeric", value: (row) => row.par },
 *     ]}
 *     getRowId={(row) => row.cusip}
 *     loading={positions.isPending}
 *     error={positions.error}
 *   /> */

import type { RowData } from "@tanstack/react-table";
import { cn } from "cn";
import type { ReactElement } from "react";

import { RowCapAlert } from "./data-table-cap.tsx";
import { defaultRowCap } from "./data-table-columns.ts";
import type { DataTableProps } from "./data-table-props.ts";
import { RowActionsMenu } from "./data-table-row-menu.tsx";
import { FooterOf, TableFor, ToolbarFor } from "./data-table-table.tsx";
import { useDataTableView } from "./data-table-view.ts";
import { ErrorAlert } from "./error-alert.tsx";
import type { FilterDefinitions } from "./filter-definitions.ts";

const noRows: readonly never[] = [];

/** The rows take the height the frame leaves them, and scroll under their heading row. */
const rowsFill =
  "flex min-h-0 flex-1 flex-col *:data-[slot=table-container]:min-h-0 *:data-[slot=table-container]:flex-1";

/** The rows' scroll padding, the sticky heading row's height for the table's density, so a row the focus moves to is
 * scrolled clear of the heading row rather than under it. */
const scrollPadding = {
  condensed: "*:data-[slot=table-container]:scroll-pt-(--table-row-condensed-height)",
  default: "*:data-[slot=table-container]:scroll-pt-(--table-row-default-height)",
  relaxed: "*:data-[slot=table-container]:scroll-pt-(--table-row-relaxed-height)",
} as const;

/** The frame: a card's surface and edge round the toolbar, ruled off above the rows, and the pages, ruled off below
 * them. */
const framedClasses = `${rowsFill} overflow-hidden rounded-xl bg-card ring-1 ring-border *:data-[slot=data-table-pagination]:border-t *:data-[slot=data-table-pagination]:px-2 *:data-[slot=data-table-pagination]:py-1 *:data-[slot=data-table-toolbar]:border-b *:data-[slot=data-table-toolbar]:p-2`;

/** No frame: the toolbar, the rows and the pages apart, for a table inside a card. */
const plainClasses = `${rowsFill} gap-3`;

/** The frame's classes, framed or plain, with the rows' scroll padding for the table's density. */
function frameClasses({
  framed,
  density,
}: Pick<DataTableProps<RowData>, "framed" | "density">): string {
  return cn(framed === false ? plainClasses : framedClasses, scrollPadding[density ?? "default"]);
}

/** A DataTable within its row cap. */
function DataTableView<
  TRow extends RowData,
  TFilters extends FilterDefinitions,
  TColumnId extends string,
>({
  className,
  ...props
}: DataTableProps<TRow, TFilters, TColumnId> & { readonly data: readonly TRow[] }): ReactElement {
  const { data, error, onRetry, rowActions } = props;
  const view = useDataTableView(props);
  if (error !== null && error !== undefined && data.length === 0) {
    return <ErrorAlert error={error} onRetry={onRetry} className={className} />;
  }
  const { table, shared, rowMenu } = view;
  const { onCloseMenu } = rowMenu;
  return (
    <div data-slot="data-table" className={cn("flex min-h-0 min-w-0 flex-col gap-3", className)}>
      <ErrorAlert error={error} onRetry={onRetry} />
      <div data-slot="data-table-frame" className={frameClasses(props)}>
        <ToolbarFor table={table} props={props} columns={shared.columns} />
        <TableFor
          table={table}
          props={props}
          rows={view.rows}
          shared={shared}
          menuOpenFor={rowMenu.menu?.open === true ? rowMenu.menu.id : undefined}
        />
        <FooterOf table={table} props={props} pages={view} />
      </div>
      {/* Made once a row's menu opens, since Base UI's menu costs a first draw even while it is closed. */}
      {rowActions === undefined || rowMenu.menu === undefined ? null : (
        <RowActionsMenu
          menu={rowMenu.menu}
          onClose={onCloseMenu}
          rows={view.kept}
          getRowId={props.getRowId}
          rowActions={rowActions}
        />
      )}
    </div>
  );
}

/** A table of a few hundred rows, or up to its row cap, whose cells may hold links and buttons, in a frame of its own.
 * @use With sorting, filtering, selection, pages, copying and export, each of whose state the app may hold. Inside a
 * Card, give it `framed={false}`. Under a FilterBar, pass its values as `filterBy`. For rows the API sends a page at a
 * time, give it `serverPages` from `usePageSearch` and the API's total. Past its row cap, or to group or pivot, use
 * parallax's Grid.
 * @see Table, Grid, FilterBar, Num, Money, CellBar, ErrorAlert, usePageSearch, pageSearchSchema
 * @controls
 * - table "{label}": the rows; each heading is a columnheader and each value a cell, as
 *   `within(table).getByRole("cell", { name: "Rates" })`.
 * - button "{header}": a sortable column's heading, which sorts by it, Shift adding it to the sort; the columnheader
 *   round it says which way in `aria-sort`, "ascending" or "descending".
 * - searchbox "Filter {label}": the toolbar's text filter, unless `filterable` is false; the rows narrow once typing
 *   pauses.
 * - checkbox "Select all rows": with `selectable`, in the heading row: ticks every row the filter shows.
 * - checkbox "Select {rowLabel}": with `selectable`, each row's, named by `rowLabel`, the first column's text unless
 *   set.
 * - status holding "{selected} of {rows} selected": with `selectable`, the count in the toolbar.
 * - button "Copy": with `selectable`, copies the selected rows.
 * - button "{action}": with `selectionActions`, each action, while a row is selected.
 * - button "Actions for {rowLabel}": with `rowActions`, each row's menu, whose items are menuitems named by the
 *   actions' labels, as `screen.getByRole("menuitem", { name: "Cancel trade" })`.
 * - button "Columns": opens the menu of the columns to show, each a menuitemcheckbox named by its heading.
 * - button "Export CSV": unless `exportable` is false.
 * - status holding "{shown} rows": the line under the rows: "8 rows", "3 of 8 rows" while filtered, or "No rows".
 * - status holding "Rows {first}–{last} of {rows}": the line under the rows while they take more than a page.
 * - button "Next page": while the rows take more than a page, beside "Previous page", in a navigation named
 *   "{label}, pages".
 *
 * @example
 * ```tsx
 * import { DataTable } from "@basis/ui";
 * const rows = [{ cusip: "91282CRF0", id: "p1", par: 5_000_000 }];
 * const columns = [{ header: "Par", id: "par", value: (row: (typeof rows)[number]) => row.par, variant: "numeric" as const }];
 *
 * <DataTable label="Positions" columns={columns} data={rows} getRowId={(row) => row.id} />;
 * ```
 */
function DataTable<
  TRow extends RowData,
  TFilters extends FilterDefinitions = FilterDefinitions,
  TColumnId extends string = string,
>({
  data,
  rowCap = defaultRowCap,
  ...props
}: DataTableProps<TRow, TFilters, TColumnId>): ReactElement {
  const rows = data ?? noRows;
  if (rows.length > rowCap) {
    return (
      <RowCapAlert
        label={props.label}
        rows={rows.length}
        cap={rowCap}
        className={props.className}
      />
    );
  }
  // Data not yet there is loading, as a query's is before it answers, unless the app says otherwise or has an error.
  const loading =
    props.loading ?? (data === undefined && (props.error === undefined || props.error === null));
  return <DataTableView {...props} data={rows} loading={loading} />;
}

export { DataTable };
export type { DataTableProps } from "./data-table-props.ts";
