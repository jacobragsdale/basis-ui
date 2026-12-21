import type { Dispatch, SetStateAction } from "react";
import { describe, expect, expectTypeOf, test } from "vite-plus/test";

import type { LoadOptions } from "#engine/limits.ts";
import type { DatasetChartProps, RowsChartProps } from "#chart/chart.tsx";
import type { GridProps } from "#grid/grid.tsx";
import type { Layout, LayoutInput } from "#layout/layout.ts";
import type { ChangedLayout, LayoutFor } from "#layout/typed.ts";
import { drillLayout } from "#pivot/drill.ts";
import type { PivotProps } from "#pivot/pivot.tsx";

/** Rows of a known type, as `useDataset<Position>` names them. */
interface Position {
  readonly ticker: string;
  readonly desk: string;
  readonly market_value: number;
}

describe("a layout typed by a dataset's rows", () => {
  test("names only the rows' columns, wherever a layout names one", () => {
    const good: LayoutFor<Position> = {
      cells: { market_value: { kind: "bar" } },
      columns: ["ticker", "market_value"],
      filters: [{ column: "desk", op: "eq", value: "Rates" }],
      formats: { market_value: { decimals: 0 } },
      measures: [{ aggregate: "sum", column: "market_value" }],
      sort: [{ column: "market_value", descending: true }],
    };
    // @ts-expect-error -- "tickr" is no column of Position.
    const column: LayoutFor<Position> = { columns: ["tickr"] };
    // @ts-expect-error -- a sort by a column Position does not have.
    const sort: LayoutFor<Position> = { sort: [{ column: "price" }] };
    // @ts-expect-error -- a format for a column Position does not have.
    const format: LayoutFor<Position> = { formats: { mv: { decimals: 0 } } };
    expectTypeOf(good).toExtend<LayoutInput>();
    expect([good, column, sort, format]).toHaveLength(4);
  });

  test("checks keys, chart settings, external filters, titles and width keys", () => {
    type Chart = NonNullable<LayoutFor<Position>["chart"]>;
    expectTypeOf<GridProps<Position>["rowKey"]>().toEqualTypeOf<keyof Position | undefined>();
    expectTypeOf<LoadOptions<Position>["primaryKey"]>().toEqualTypeOf<
      keyof Position | null | undefined
    >();
    expectTypeOf<RowsChartProps<Position>["x"]>().toEqualTypeOf<keyof Position>();
    expectTypeOf<Chart["tooltip"]>().toEqualTypeOf<(keyof Position)[] | undefined>();
    expectTypeOf<
      NonNullable<GridProps<Position>["externalFilters"]>[number]["column"]
    >().toEqualTypeOf<keyof Position>();
    const widths: LayoutFor<Position> = {
      column_widths: { desk: 150, __tree: 80 },
    };
    // @ts-expect-error -- unknown width key.
    const bad: LayoutFor<Position> = { column_widths: { tickr: 120 } };
    // @ts-expect-error -- a measure's title goes on the measure.
    const title: LayoutFor<Position> = { titles: { "sum(market_value)": "Market value" } };
    // @ts-expect-error -- a total sits under its column, whose title it takes.
    const total: LayoutInput = { totals: [{ aggregate: "sum", column: "x", title: "X" }] };
    expect([widths, bad, title, total]).toHaveLength(4);
  });

  test("names the column of every measure but a count of the rows, as the engine needs", () => {
    const counted: LayoutFor<Position> = {
      group_by: ["desk"],
      measures: [{ aggregate: "count_all" }, { aggregate: "count", column: "ticker" }],
      totals: [{ aggregate: "count", column: "market_value" }],
    };
    // @ts-expect-error -- a count counts a column's values and names the column; count_all counts the rows.
    const count: LayoutFor<Position> = { measures: [{ aggregate: "count" }] };
    // @ts-expect-error -- as a layout of rows of no known type does.
    const anyCount: LayoutInput = { measures: [{ aggregate: "count" }] };
    // @ts-expect-error -- a sum of nothing.
    const total: LayoutInput = { totals: [{ aggregate: "sum", column: null }] };
    expect([counted, count, anyCount, total]).toHaveLength(4);
  });

  test("takes any name for rows of no known type, as LayoutInput does", () => {
    expectTypeOf<LayoutFor<object>>().toEqualTypeOf<LayoutInput>();
    expectTypeOf<LayoutFor<Record<string, unknown>>>().toEqualTypeOf<LayoutInput>();
  });
});

/** What `useState<T>()` gives to set the state with, which a page passes as `onLayoutChange`. */
type Setter<TValue> = Dispatch<SetStateAction<TValue>>;

/** The callbacks that hand a layout the user changed back to the page, by component. */
interface LayoutChanges<TRow extends object> {
  readonly grid: NonNullable<GridProps<TRow>["onLayoutChange"]>;
  readonly pivot: NonNullable<PivotProps<TRow>["onLayoutChange"]>;
  readonly chart: NonNullable<DatasetChartProps<TRow>["onLayoutChange"]>;
}

describe("a layout kept in the page's state", () => {
  test("comes back whole, as the grid makes it, naming only the rows' columns", () => {
    expectTypeOf<Layout>().toExtend<ChangedLayout>();
    expectTypeOf<ChangedLayout<Position>>().toExtend<Layout>();
    expectTypeOf<ChangedLayout<Position>>().toExtend<LayoutFor<Position>>();
  });

  test("goes to the grid, the pivot and the chart and comes back as the same type, for rows of a known type", () => {
    // const [layout, setLayout] = useState<LayoutFor<Position>>(...); <Grid layout={layout} onLayoutChange={setLayout} />
    expectTypeOf<LayoutFor<Position>>().toExtend<GridProps<Position>["layout"]>();
    expectTypeOf<LayoutFor<Position>>().toExtend<PivotProps<Position>["layout"]>();
    expectTypeOf<LayoutFor<Position>>().toExtend<DatasetChartProps<Position>["layout"]>();
    expectTypeOf<Setter<LayoutFor<Position>>>().toExtend<LayoutChanges<Position>["grid"]>();
    expectTypeOf<Setter<LayoutFor<Position>>>().toExtend<LayoutChanges<Position>["pivot"]>();
    expectTypeOf<Setter<LayoutFor<Position>>>().toExtend<LayoutChanges<Position>["chart"]>();
  });

  test("comes back as LayoutInput for rows of no known type, and as the full Layout it is", () => {
    expectTypeOf<Setter<LayoutInput>>().toExtend<LayoutChanges<object>["grid"]>();
    expectTypeOf<Setter<LayoutInput>>().toExtend<LayoutChanges<object>["pivot"]>();
    expectTypeOf<Setter<LayoutInput>>().toExtend<LayoutChanges<object>["chart"]>();
    expectTypeOf<Setter<Layout>>().toExtend<LayoutChanges<Position>["grid"]>();
    expectTypeOf<Setter<Layout>>().toExtend<LayoutChanges<Position>["pivot"]>();
    expectTypeOf<Setter<Layout>>().toExtend<LayoutChanges<Position>["chart"]>();
  });
});

describe("the rows behind a value of a pivot kept in the page's state", () => {
  test("drill from the layout as the page holds it, and come back as one of the same rows", () => {
    // const [layout, setLayout] = useState<LayoutFor<Position>>(...); setLayout(drillLayout(layout, ["Rates"]));
    const pivot: LayoutFor<Position> = {
      dataset: "positions",
      group_by: ["desk"],
      measures: [{ aggregate: "sum", column: "market_value" }],
    };
    const drilled = drillLayout(pivot, ["Rates"]);
    expectTypeOf(drillLayout<Position>)
      .parameter(0)
      .toEqualTypeOf<LayoutFor<Position>>();
    expectTypeOf(drilled).toEqualTypeOf<ChangedLayout<Position>>();
    expectTypeOf(drilled).toExtend<SetStateAction<LayoutFor<Position>>>();
    expect(drilled.filters).toStrictEqual([
      { column: "desk", columns: [], op: "eq", value: "Rates", values: [] },
    ]);
    expect(drilled.group_by).toStrictEqual([]);
  });

  test("drill from a layout of rows of no known type, or the full Layout", () => {
    expectTypeOf(drillLayout).parameter(0).toEqualTypeOf<LayoutInput>();
    expectTypeOf<Layout>().toExtend<Parameters<typeof drillLayout>[0]>();
    expectTypeOf(drillLayout).returns.toEqualTypeOf<ChangedLayout>();
  });
});
