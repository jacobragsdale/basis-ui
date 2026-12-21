/* `<Chart>`: every chart of the firm's apps, drawn by parallax on a Canvas 2D surface. It takes a dataset that
 * `useDataset` loads and a layout whose `chart` section says what to draw:
 *
 *   <Chart dataset={prices} layout={{ filters, chart: { kind: "candlestick", x: "date", ohlc } }} />
 *
 * or, for a small chart, the rows themselves, which it makes into an Arrow table and loads:
 *
 *   <Chart rows={rows} kind="bar" x="sector" y="exposure" />
 *
 * The engine, in its worker, reduces line, area, scatter, histogram, candlestick and OHLC charts to the plot's pixels;
 * bar charts, heatmaps, pies and waterfalls draw the layout's grouped view. The legend hides and shows series, drawings and their
 * tools sit on charts along an x axis, the wheel zooms, a drag pans, Shift and drag brushes, a click selects a bar, a
 * slice or a scatter's dot, and crosshairs of the same dataset and x move together. The canvas carries a text
 * alternative: what the chart draws, and the values it shows. */

import { useId } from "react";
import type { ReactNode } from "react";

import type { AnyRow, ColumnOf, LayoutFor } from "#layout/typed.ts";
import type { Dataset } from "#react/use-dataset.ts";
import { useSameValue } from "#react/same-value.ts";
import { useDataset } from "#react/use-dataset.ts";

import { ChartView } from "./chart-view.tsx";
import type { ChartOptions, ChartViewProps } from "./chart-view.tsx";
import { aggregateProblem, axisProblem, columnsOf, smallLayout } from "./small-data.ts";
import type { ChartSettings, SmallChart } from "./small-data.ts";
import { useRowOrder, useSmallTable } from "./use-small-table.ts";

/** `<Chart>` over a dataset that `useDataset` loads. */
/** `<Chart>` over a dataset, whose layout names only its columns when its rows are of a known type. */
type DatasetChartProps<TRow extends AnyRow = AnyRow> = Omit<
  ChartViewProps,
  "dataset" | "layout" | "order" | "source" | "problem" | "onLayoutChange"
> &
  Pick<ChartOptions<TRow>, "onLayoutChange"> & {
    /** The dataset to draw, from `useDataset`. */
    readonly dataset: Dataset<TRow>;
    /** The view and its chart, as a layout: its `chart` section says what to draw. A dataset of rows of a known type,
     * `useDataset<Position>`, takes only its columns' names. */
    readonly layout: LayoutFor<TRow>;
  };

/** `<Chart>` over rows the page holds. The rows determine which columns the chart may plot. */
interface RowsChartProps<TRow extends AnyRow = AnyRow>
  extends ChartOptions<TRow>, SmallChart<ColumnOf<NoInfer<TRow>>> {
  /** The rows, such as an API's; the chart reads only its x, y and series columns, each a number, text, a
   * `YYYY-MM-DD` date, an ISO timestamp such as `2026-11-12T14:30:00Z` or a boolean, and null or absent where a row
   * has none. */
  readonly rows: readonly TRow[];
  /** More of the chart's settings, such as `stacked` bars or a `donut: false` pie. */
  readonly settings?: ChartSettings<NoInfer<TRow>>;
  /** How the engine formats the columns' values, as a layout's `formats` say. */
  readonly formats?: LayoutFor<NoInfer<TRow>>["formats"];
  /** What the rows are, for the status line and the text alternative: "rows" by default. */
  readonly name?: string;
}

type ChartProps = DatasetChartProps | RowsChartProps;

/**
 * A small chart: the rows made into a table of its own, loaded under a name no other chart takes. The chart keeps its
 * table while the rows' plotted columns hold the same values, however often the page builds them, so it loads them
 * once; rows it cannot type are its own problem, shown in place of the plot. The name holds the columns and their
 * kinds, since the engine reloads a dataset only with the columns it has.
 */
function RowsChart(props: RowsChartProps): ReactNode {
  const { rows, kind, x, y, series, aggregate, settings, formats, name, ...options } = props;
  const small = {
    kind,
    x,
    y,
    ...(series === undefined ? {} : { series }),
    ...(aggregate === undefined ? {} : { aggregate }),
  };
  const id = useId().replaceAll(/[^\w-]/gu, "");
  const table = useSmallTable(rows, columnsOf(small, settings));
  const problem =
    table.problem ?? axisProblem(small, table, settings ?? {}) ?? aggregateProblem(small, table);
  const columns = Object.entries(table.kinds).map(([column, held]) => `${column}:${held}`);
  const dataset = useDataset(
    ["rows", id, ...columns].join("-"),
    problem === null ? table.bytes : null,
  );
  // The same layout while its values are, so that a page building its settings afresh each render opens nothing.
  const layout = useSameValue({
    ...smallLayout(small, settings, table),
    ...(formats === undefined ? {} : { formats }),
  });
  return (
    <ChartView
      {...options}
      dataset={dataset}
      layout={layout}
      order={useRowOrder(kind, table.values[x])}
      problem={problem}
      source={name ?? "rows"}
    />
  );
}

/** A chart of a dataset, as a layout describes it, or of rows the page holds.
 *
 * @use For every chart of a dataset, or of rows the page holds, from a line to a candlestick or a waterfall. For a
 * series too small to load parallax for, use `@basis/ui`'s Sparkline; for a bar behind a table cell's text, CellBar.
 * @see ParallaxProvider, useDataset, Grid, LayoutInput, LayoutChart, Sparkline, CellBar
 *
 * @example
 * ```tsx
 * import { Chart } from "@basis/ui/analytics";
 *
 * const curve = [
 *   { tenor: "2Y", yield: 0.0412 },
 *   { tenor: "10Y", yield: 0.0438 },
 * ];
 *
 * <div className="h-80">
 *   <Chart
 *     rows={curve}
 *     kind="line"
 *     x="tenor"
 *     y="yield"
 *     settings={{ axis: "tenor" }}
 *     name="Treasury yields"
 *   />
 * </div>;
 * ```
 */
function Chart<TRow extends AnyRow = AnyRow>(
  props: DatasetChartProps<TRow> | RowsChartProps<TRow>,
): ReactNode;
function Chart(props: ChartProps): ReactNode {
  return "rows" in props ? <RowsChart {...props} /> : <ChartView {...props} />;
}

export { Chart };
export type { ChartProps, DatasetChartProps, RowsChartProps };
