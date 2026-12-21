/* The small-data form's table and group order, kept by each chart for as long as its rows' plotted columns hold the
 * same values, so that a page that builds its rows afresh each render loads them once and repaints nothing. */

import { useMemo } from "react";

import type { LayoutChart } from "#layout/chart.ts";

import type { CategoryData } from "./model-types.ts";
import { reorderedKinds, rowOrder } from "./small-data.ts";
import { smallTable, tableContent } from "./small-table.ts";
import type { ChartRow, ChartValue, SmallTable } from "./small-table.ts";

/** The column names a key written by `JSON.stringify` holds. */
function namesOf(key: string): readonly string[] {
  const parsed: unknown = JSON.parse(key);
  return Array.isArray(parsed) ? parsed.filter((name) => typeof name === "string") : [];
}

/** The table of `rows`' columns `columns`. The rows are read again only when they, or the columns, change, and the
 * table is made again only when what they hold changes: rows built afresh each render with the same values make the
 * same content, and keep the table. */
function useSmallTable(rows: readonly ChartRow[], columns: readonly string[]): SmallTable {
  const columnsKey = JSON.stringify(columns);
  const content = useMemo(() => tableContent(rows, namesOf(columnsKey)), [rows, columnsKey]);
  return useMemo(() => smallTable(content), [content]);
}

/** The order a chart of `kind` puts its groups in, the rows' order of `xValues`, or null for a kind that keeps the
 * engine's, or without values: the same function while the values are the same. */
function useRowOrder(
  kind: LayoutChart["kind"],
  xValues: readonly ChartValue[] | undefined,
): ((data: CategoryData) => CategoryData) | null {
  return useMemo(
    () => (xValues !== undefined && reorderedKinds.has(kind) ? rowOrder(xValues) : null),
    [kind, xValues],
  );
}

export { useRowOrder, useSmallTable };
