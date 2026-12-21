/* The small-data form of `<Chart>`: the layout a small chart draws its table with, the order of its groups, and what
 * its axis cannot take. `small-table.ts` makes the rows into the table. */

import { groupedKinds } from "#layout/chart.ts";
import type { LayoutChart } from "#layout/chart.ts";
import { measureHeader } from "#layout/layout.ts";
import type { ColumnAggregate, LayoutInput, LayoutScalar } from "#layout/layout.ts";
import type { AnyRow, LayoutFor } from "#layout/typed.ts";
import { measure } from "#pivot/measures.ts";

import type { CategoryData } from "./model-types.ts";
import { aChart } from "./settings-problems.ts";
import type { ChartValue, SmallTable } from "./small-table.ts";

/** A chart's settings beyond its kind and columns, such as `stacked`, `horizontal`, `donut` or `log_y`. */
type ChartSettings<TRow extends AnyRow = AnyRow> = Omit<
  NonNullable<LayoutFor<TRow>["chart"]>,
  "kind" | "x" | "y" | "series"
>;

/** How a small chart makes one value of several rows: an aggregate that needs only the column it reads. */
type SmallAggregate = Exclude<ColumnAggregate, "percentile" | "weighted_mean">;

/** What a small chart draws: its kind, its x column, its y column or columns, and a column that splits it. */
interface SmallChart<TColumn extends string = string> {
  /** What to draw, such as `line`, `bar` or `scatter`, as a layout's `chart.kind` names it. */
  readonly kind: LayoutChart["kind"];
  /** The column along the x axis, or of a bar chart's or a pie's categories. */
  readonly x: TColumn;
  /** The column of values, or the columns, each a series. */
  readonly y: TColumn | readonly TColumn[];
  /** The column whose values split the rows into series, each in its own colour. */
  readonly series?: TColumn;
  /** How a bar chart, heatmap, pie or waterfall makes one value of the rows that share an `x`, and a `series`, such as
   * `sum` for amounts or `mean` for yields. Without it, rows that do are a problem, shown in place of the plot. */
  readonly aggregate?: SmallAggregate;
}

/** The kinds that draw the layout's grouped view, whose x groups the rows, and whose groups are put in the rows'
 * order after the engine's: not a waterfall, whose running totals the engine sums in the rows' order itself. */
const reorderedKinds: ReadonlySet<LayoutChart["kind"]> = new Set(["bar", "heatmap", "pie"]);

/** The kinds drawn along an x axis that takes dates, times and numbers, or text only as tenors. */
const axisKinds: ReadonlySet<LayoutChart["kind"]> = new Set([
  "line",
  "area",
  "scatter",
  "histogram",
]);

/** The columns a small chart's settings read: a right axis's, events, and a scatter's size, id, tooltip and fit columns. */
function settingsColumns(settings: ChartSettings): readonly string[] {
  return [
    ...(settings.y_right ?? []),
    settings.events,
    settings.size,
    settings.id,
    ...(settings.tooltip ?? []),
    settings.fit,
  ].filter((column) => typeof column === "string");
}

/** The columns a small chart reads: its x, y and series, and those its settings name. */
function columnsOf(chart: SmallChart, settings: ChartSettings = {}): readonly string[] {
  const ys = typeof chart.y === "string" ? [chart.y] : chart.y;
  const series = chart.series === undefined ? [] : [chart.series];
  return [...new Set([chart.x, ...ys, ...series, ...settingsColumns(settings)])];
}

/** Why a small chart cannot draw its table's x column on its axis, with what to change, or null when it can. */
function axisProblem(chart: SmallChart, table: SmallTable, settings: ChartSettings): string | null {
  const textAxis = settings.axis === "tenor";
  if (!axisKinds.has(chart.kind) || table.kinds[chart.x] !== "text" || textAxis) {
    return null;
  }
  return `Column ${chart.x} holds text, and ${aChart(chart.kind).toLowerCase()}'s x axis takes dates, times or numbers: give tenors such as 2Y with settings={{ axis: "tenor" }}, or draw categories as a bar chart`;
}

/** The first two rows of `keys` that are the same and both have a value of `values`, or null when each is once. */
function repeatedRows(
  keys: readonly string[],
  values: readonly ChartValue[],
): readonly [number, number] | null {
  const seen = new Map<string, number>();
  for (const [row, key] of keys.entries()) {
    const first = seen.get(key);
    if ((values[row] ?? null) !== null) {
      if (first !== undefined) {
        return [first, row];
      }
      seen.set(key, row);
    }
  }
  return null;
}

/** Why a small chart cannot draw its rows as they are given: a grouped chart draws one value for each x, and series, so
 * rows that share them need an aggregate, which every other chart, drawing each row, does not take. Null when it
 * can. */
function aggregateProblem(chart: SmallChart, table: SmallTable): string | null {
  const kind = aChart(chart.kind).toLowerCase();
  if (!groupedKinds.has(chart.kind)) {
    return chart.aggregate === undefined
      ? null
      : `${aChart(chart.kind)} draws every row, and takes no aggregate: leave aggregate out, or aggregate the rows before the chart`;
  }
  if (chart.aggregate !== undefined) {
    return null;
  }
  const by = [chart.x, ...(chart.series === undefined ? [] : [chart.series])];
  const held = (row: number): readonly ChartValue[] =>
    by.map((column) => table.values[column]?.[row] ?? null);
  const keys = (table.values[chart.x] ?? []).map((_value, row) => JSON.stringify(held(row)));
  for (const column of typeof chart.y === "string" ? [chart.y] : chart.y) {
    const rows = repeatedRows(keys, table.values[column] ?? []);
    if (rows !== null) {
      const [first, second] = rows;
      const shared = held(first)
        .map((value, index) => `${by[index] ?? ""} ${JSON.stringify(value)}`)
        .join(" and ");
      return `Rows ${String(first + 1)} and ${String(second + 1)} share ${shared}, and ${kind} draws one value for each: give aggregate="sum" for amounts that add up, aggregate="mean" for prices or yields, or one row for each`;
    }
  }
  return null;
}

/** A waterfall's steps in the order its x text first appears in the rows, as an order the engine sums them in. A date,
 * a number or a boolean sorts as itself, and takes no order. */
function rowsOrders(table: SmallTable, x: string): LayoutInput["orders"] {
  const values = [...new Set(table.values[x])];
  const texts = values.filter((value): value is string => typeof value === "string");
  return table.kinds[x] === "text" && texts.length === values.length
    ? { [x]: { values: texts } }
    : undefined;
}

/** The measures a grouped small chart draws, and their titles: each y by the chart's aggregate, or, without one, the
 * one value its rows give each x, a sum of one, headed by its column. */
function smallMeasures(
  ys: readonly string[],
  aggregate: SmallAggregate | undefined,
): Pick<LayoutInput, "measures" | "titles"> {
  const measures = ys.map((column) => measure(aggregate ?? "sum", column));
  return aggregate === undefined
    ? {
        measures,
        titles: Object.fromEntries(measures.map((one, at) => [measureHeader(one), ys[at] ?? ""])),
      }
    : { measures };
}

/**
 * The layout a small chart draws: grouped kinds draw each y by x, split by `series`, a waterfall's steps in the order
 * the rows give its x text; the others plot x against y.
 */
function smallLayout(
  chart: SmallChart,
  options: ChartSettings = {},
  table: SmallTable | null = null,
): LayoutInput {
  const ys = typeof chart.y === "string" ? [chart.y] : [...chart.y];
  const split = chart.series === undefined ? [] : [chart.series];
  if (groupedKinds.has(chart.kind)) {
    const orders =
      chart.kind === "waterfall" && table !== null ? rowsOrders(table, chart.x) : undefined;
    return {
      chart: { ...options, kind: chart.kind },
      group_by: [chart.x],
      ...smallMeasures(ys, chart.aggregate),
      split_by: split,
      ...(orders === undefined ? {} : { orders }),
    };
  }
  return {
    chart: {
      ...options,
      kind: chart.kind,
      x: chart.x,
      y: ys,
      ...(chart.series === undefined ? {} : { series: chart.series }),
    },
  };
}

/** `values` in the order `order` gives by index. */
function inOrder<TValue>(values: readonly TValue[], order: readonly number[]): TValue[] {
  return order.flatMap((index) => {
    const value = values[index];
    return value === undefined ? [] : [value];
  });
}

/** Puts a grouped chart's groups in the order their x first appears in the rows, rather than the engine's order by
 * key; "Other", which stands for several, stays last. A frame reports a date's key as its `YYYY-MM-DD` text, as the
 * rows give it. */
function rowOrder(xValues: readonly ChartValue[]): (data: CategoryData) => CategoryData {
  const firstSeen = new Map<LayoutScalar, number>();
  for (const [index, key] of xValues.entries()) {
    if (!firstSeen.has(key)) {
      firstSeen.set(key, index);
    }
  }
  return (data) => {
    const rank = (group: number): number =>
      data.others[group] === true
        ? Number.POSITIVE_INFINITY
        : (firstSeen.get(data.keys[group] ?? null) ?? xValues.length);
    const order = data.categories
      .map((_category, group) => group)
      .toSorted((first, second) => rank(first) - rank(second));
    return {
      ...data,
      categories: inOrder(data.categories, order),
      keys: inOrder(data.keys, order),
      others: inOrder(data.others, order),
      series: data.series.map((series) => ({
        ...series,
        texts: inOrder(series.texts, order),
        values: inOrder(series.values, order),
      })),
    };
  };
}

export { aggregateProblem, axisProblem, columnsOf, reorderedKinds, rowOrder, smallLayout };
export type { ChartSettings, SmallChart };
