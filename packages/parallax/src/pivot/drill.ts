/* Drilling through a pivot's value into the rows behind it: a flat view of the same dataset, filtered to the group's
 * rows, which the pivot shows below its table until the groups or filters change. */

import { parseLayout } from "#layout/layout.ts";
import type { Layout, LayoutFilter, LayoutScalar } from "#layout/layout.ts";
import type { AnyRow, ChangedLayout, LayoutFor } from "#layout/typed.ts";

/** A filter of `column` to `value`, or to blanks for null. */
function matching(column: string, value: LayoutScalar): LayoutFilter {
  const base = { column, columns: [], value: null, values: [] };
  return value === null ? { ...base, op: "is_null" } : { ...base, op: "eq", value };
}

/** A filter per level: each value under the column of its level. */
function levelFilters(
  columns: readonly string[],
  values: readonly LayoutScalar[],
): readonly LayoutFilter[] {
  return values.flatMap((value, level) => {
    const column = columns[level];
    return column === undefined ? [] : [matching(column, value)];
  });
}

/** A measure's header as the engine names it: `sum(par)`, `wmean(ytm by market_value)` or `count(*)`, then how it is
 * shown, as `sum(par) % of total`. */
const measureHeader =
  /^[a-z_]+\((?<inner>.*)\)(?: % of (?:total|column|row|parent)| running total)?$/u;

/** Whether `key` is the header of one of `measures`, which a flat view has no column for. */
function namesMeasure(key: string, measures: Layout["measures"]): boolean {
  const inner = measureHeader.exec(key)?.groups?.["inner"];
  if (inner === undefined) {
    return false;
  }
  return (
    inner === "*" ||
    measures.some(
      ({ column }) =>
        column !== null &&
        column !== undefined &&
        (inner === column || inner.startsWith(`${column} by `)),
    )
  );
}

/**
 * A flat view of the rows behind one group: the pivot's filters plus one filter per group level and, for a cell under
 * column pivots, one per pivot level, with the pivot's formats and its columns' titles. A title of a measure's header, as `"sum(par)"`, is left out: the
 * flat view has no such column, and the engine refuses a title that names none. An empty path is the grand total. It takes the layout
 * as a page holds it, a `LayoutFor<Row>` with the defaults left out, and gives one that names the same rows' columns.
 */
function drillLayout<TRow extends AnyRow = AnyRow>(
  layout: LayoutFor<TRow>,
  path: readonly LayoutScalar[],
  split?: readonly LayoutScalar[] | null,
): ChangedLayout<TRow>;
function drillLayout(
  given: Layout | LayoutFor<AnyRow>,
  path: readonly LayoutScalar[],
  split: readonly LayoutScalar[] | null = null,
): Layout {
  const layout = parseLayout(given);
  const levels = [
    ...levelFilters(layout.group_by, path),
    ...levelFilters(layout.split_by, split ?? []),
  ];
  return {
    ...layout,
    column_widths: {},
    columns: [],
    expand_depth: 0,
    expanded: [],
    filters: [...layout.filters, ...levels],
    group_by: [],
    group_sort: { by: "key", descending: false },
    having: [],
    measures: [],
    sort: [],
    split_by: [],
    titles: Object.fromEntries(
      Object.entries(layout.titles).filter(([key]) => !namesMeasure(key, layout.measures)),
    ),
    top_n: null,
  };
}

/** What decides the rows behind a group: the dataset, its filters, its search and the groups. When it changes, rows
 * drilled into no longer add up to the values above them. */
function drillSource(layout: Layout): string {
  return JSON.stringify([
    layout.dataset,
    layout.parameters,
    layout.filters,
    layout.search,
    layout.group_by,
    layout.split_by,
  ]);
}

export { drillLayout, drillSource };
