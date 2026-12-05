/* DataTable's footer: a status line of the rows it shows, which a screen reader reads out as a filter, a sort or a page
 * changes them, and, when it pages, which page this is and the buttons to the pages beside it. A page's button stays
 * focusable at the end it would pass, so pressing through to the last page does not drop the focus. */

import type { ReactElement } from "react";

import { ChevronLeftIcon } from "#vendor/lucide/chevron-left.tsx";
import { ChevronRightIcon } from "#vendor/lucide/chevron-right.tsx";

import { Button } from "./button.tsx";

const counts = new Intl.NumberFormat("en-US");

/** A column the table sorts by, named by its heading. */
interface SortedBy {
  readonly header: string;
  readonly desc: boolean;
}

/** The pages of a paged table: the page showing, from 0, how many, and a page's rows. */
interface Pages {
  readonly pageIndex: number;
  readonly pageCount: number;
  readonly pageSize: number;
  readonly onPrevious: (() => void) | undefined;
  readonly onNext: (() => void) | undefined;
}

interface DataTableFooterProps {
  /** The table's name, which names its pages' navigation, as "Coupon schedule, pages", apart from the app's. */
  readonly label: string;
  /** How many rows the filters show, across every page. */
  readonly rows: number;
  /** How many rows the table holds before any filter. */
  readonly total: number;
  /** The sort, which the status line says to a screen reader, since a sort changes no count. */
  readonly sortedBy: readonly SortedBy[];
  /** The pages, or `undefined` for a table that shows every row. */
  readonly pages: Pages | undefined;
}

/** The rows a page shows, as `Rows 26–50 of 120`. */
function pageRowsText(pageIndex: number, pageSize: number, rows: number): string {
  if (rows === 0) {
    return "No rows";
  }
  const first = pageIndex * pageSize + 1;
  const last = Math.min(rows, first + pageSize - 1);
  return `Rows ${counts.format(first)}–${counts.format(last)} of ${counts.format(rows)}`;
}

/** The rows an unpaged table shows, as `120 rows`, or `8 of 120 rows` when a filter hides some. */
function allRowsText(rows: number, total: number): string {
  if (rows === 0) {
    return "No rows";
  }
  const noun = total === 1 ? "row" : "rows";
  return rows === total
    ? `${counts.format(total)} ${noun}`
    : `${counts.format(rows)} of ${counts.format(total)} ${noun}`;
}

/** The sort in words, as `, sorted by Par, descending, then Issuer, ascending`, or nothing when unsorted. */
function sortText(sortedBy: readonly SortedBy[]): string {
  if (sortedBy.length === 0) {
    return "";
  }
  const each = sortedBy.map(
    ({ header, desc }) => `${header}, ${desc ? "descending" : "ascending"}`,
  );
  return `, sorted by ${each.join(", then ")}`;
}

/** The buttons to the pages beside this one, and which page this is. */
function PageButtons({
  label,
  pages,
}: {
  readonly label: string;
  readonly pages: Pages;
}): ReactElement {
  const { pageIndex, pageCount, onPrevious, onNext } = pages;
  return (
    <nav aria-label={`${label}, pages`} className="flex items-center gap-2">
      <Button
        variant="outline"
        size="icon-sm"
        aria-label="Previous page"
        disabled={onPrevious === undefined}
        focusableWhenDisabled
        onClick={onPrevious}
      >
        <ChevronLeftIcon />
      </Button>
      <span>{`Page ${counts.format(pageIndex + 1)} of ${counts.format(Math.max(pageCount, 1))}`}</span>
      <Button
        variant="outline"
        size="icon-sm"
        aria-label="Next page"
        disabled={onNext === undefined}
        focusableWhenDisabled
        onClick={onNext}
      >
        <ChevronRightIcon />
      </Button>
    </nav>
  );
}

/** The line under a DataTable: the rows it shows, and its pages when it pages. */
function DataTableFooter({
  label,
  rows,
  total,
  sortedBy,
  pages,
}: DataTableFooterProps): ReactElement {
  return (
    <div
      data-slot="data-table-pagination"
      className="flex flex-wrap items-center justify-end gap-2 text-sm text-muted-foreground tabular-nums"
    >
      <output aria-live="polite">
        {/* The rows in a span of their own, so the words seen are found by themselves, without the sort's. */}
        <span>
          {pages === undefined
            ? allRowsText(rows, total)
            : pageRowsText(pages.pageIndex, pages.pageSize, rows)}
        </span>
        <span className="sr-only">{sortText(sortedBy)}</span>
      </output>
      {pages === undefined ? null : <PageButtons label={label} pages={pages} />}
    </div>
  );
}

/** The line under a table, at `page` of the `rows` the filters keep, with its pages when `paged`. */
function FooterFor({
  label,
  paged,
  page,
  pageSize,
  rows,
  total,
  sortedBy,
  onPageChange,
}: {
  readonly label: string;
  readonly paged: boolean;
  readonly page: number;
  readonly pageSize: number;
  readonly rows: number;
  readonly total: number;
  readonly sortedBy: readonly SortedBy[];
  readonly onPageChange: (page: number) => void;
}): ReactElement {
  const pageCount = Math.ceil(rows / pageSize);
  const pages: Pages | undefined = paged
    ? {
        onNext:
          page + 1 < pageCount
            ? () => {
                onPageChange(page + 1);
              }
            : undefined,
        onPrevious:
          page > 0
            ? () => {
                onPageChange(page - 1);
              }
            : undefined,
        pageCount,
        pageIndex: page,
        pageSize,
      }
    : undefined;
  return (
    <DataTableFooter label={label} rows={rows} total={total} sortedBy={sortedBy} pages={pages} />
  );
}

export { FooterFor };
export type { SortedBy };
