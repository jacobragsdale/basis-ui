/* Layouts typed by a dataset's rows. `useDataset<Position>(...)` gives a dataset whose views' layouts name only the
 * columns of `Position`: a column, a group, a pin, a sort, a filter, a measure's column, weight or unit, a title, a
 * format, a cell kind, a rule or an order naming any other is a type error where it is written, not the engine's refusal when it
 * runs. A dataset of rows of no known type takes any name, as `LayoutInput` does. */

import type { Layout, LayoutInput } from "./layout.ts";

/** Rows of no known type. */
type AnyRow = object;

/** The column names of rows of `TRow`: its string keys, or any name for rows of no known type. */
type ColumnOf<TRow> = string extends keyof TRow
  ? string
  : [Extract<keyof TRow, string>] extends [never]
    ? string
    : Extract<keyof TRow, string>;

/** An item of one of the layout's lists, as written. */
type ItemOf<TKey extends keyof LayoutInput> =
  NonNullable<LayoutInput[TKey]> extends readonly (infer TItem)[] ? TItem : never;
/** A value of one of the layout's records by column, as written. */
type ValueOf<TKey extends keyof LayoutInput> =
  NonNullable<LayoutInput[TKey]> extends Readonly<Record<string, infer TValue>> ? TValue : never;

/** One kind of measure as written, its column, weight and unit columns of `TColumn`: `count_all` may name a column,
 * and every other aggregate names one. */
type RetypedMeasure<TMeasure, TColumn extends string> = Omit<
  TMeasure,
  "column" | "unit_column" | "weight"
> & {
  readonly weight?: TColumn | null;
  readonly unit_column?: TColumn | null;
} & (TMeasure extends { readonly aggregate: "count_all" }
    ? { readonly column?: TColumn | null }
    : { readonly column: TColumn });

/** Each kind of `TMeasure`, a measure or a total, its column, weight and unit columns of `TColumn`. */
type MeasureOf<TMeasure, TColumn extends string> = TMeasure extends unknown
  ? RetypedMeasure<TMeasure, TColumn>
  : never;

type ChartInput = NonNullable<LayoutInput["chart"]>;
type SourceField = "x" | "y" | "y_right" | "series" | "events" | "size" | "id" | "tooltip" | "fit";

/** Retain the protocol's optional fields and defaults while checking source columns. */
type ChartFor<TColumn extends string> = Omit<ChartInput, SourceField> & {
  x?: TColumn;
  y?: TColumn[];
  y_right?: TColumn[];
  series?: TColumn | null;
  events?: TColumn | null;
  size?: TColumn;
  id?: TColumn;
  tooltip?: TColumn[];
  fit?: TColumn;
};

/** The layout's fields that name columns. */
type ColumnFields =
  | "chart"
  | "cells"
  | "column_widths"
  | "columns"
  | "filters"
  | "formats"
  | "group_by"
  | "measures"
  | "orders"
  | "pinned"
  | "rules"
  | "sort"
  | "split_by"
  | "titles"
  | "totals";

/** A layout as written whose every column name is one of `TColumn`. */
type TypedLayout<TColumn extends string> = Omit<LayoutInput, ColumnFields> & {
  chart?: ChartFor<TColumn> | null;
  columns?: TColumn[];
  group_by?: TColumn[];
  split_by?: TColumn[];
  pinned?: TColumn[];
  sort?: (Omit<ItemOf<"sort">, "column"> & { column: TColumn })[];
  filters?: (Omit<ItemOf<"filters">, "column" | "columns"> & {
    column: TColumn;
    columns?: TColumn[];
  })[];
  measures?: MeasureOf<ItemOf<"measures">, TColumn>[];
  totals?: MeasureOf<ItemOf<"totals">, TColumn>[];
  formats?: Partial<Record<TColumn, ValueOf<"formats">>>;
  cells?: Partial<Record<TColumn, ValueOf<"cells">>>;
  rules?: Partial<Record<TColumn, ValueOf<"rules">>>;
  column_widths?: Partial<Record<TColumn | "__tree", number>>;
  titles?: Partial<Record<TColumn, string>>;
  orders?: Partial<Record<TColumn, Exclude<ValueOf<"orders">, { by: string }> | { by: TColumn }>>;
};

/** A layout as written for a dataset of rows of `TRow`: one naming only its columns, or any `LayoutInput` for rows of no
 * known type. */
type LayoutFor<TRow> = string extends ColumnOf<TRow> ? LayoutInput : TypedLayout<ColumnOf<TRow>>;

/** A layout a grid, a pivot or a chart gives back once the user changes it: a whole `Layout`, every default filled in,
 * that names only the columns of rows of `TRow`, since the user picks among the dataset's own. It is a `LayoutFor<TRow>`
 * too, so the setter of `useState<LayoutFor<Position>>()` takes it as `onLayoutChange={setLayout}`, as that of a
 * `useState<LayoutInput>()` or a `useState<Layout>()` does. */
type ChangedLayout<TRow = AnyRow> = Layout & LayoutFor<TRow>;

export type { AnyRow, ChangedLayout, ColumnOf, LayoutFor, TypedLayout };
