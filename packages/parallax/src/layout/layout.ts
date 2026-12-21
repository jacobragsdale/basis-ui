/* Layouts: the JSON document that describes a view.
 *
 * The Rust types in `parallax-protocol` are the source of truth. This schema mirrors them, so that a layout from
 * storage or a URL is checked before use.
 * A test reads the layouts the Rust crate writes, in `tests/fixtures/layouts.json`, and requires each to come back
 * unchanged, so the two cannot drift. */

import { z } from "zod";

import { chartSchema } from "./chart.ts";
import { cellFields } from "./cells.ts";
import { formatSchema, measureHeader, measureSchema } from "./measure.ts";
import type { LayoutMeasureInput } from "./measure.ts";
import { count, filterOps, name, scalar, width } from "./scalars.ts";
import type { FilterOp } from "./scalars.ts";

/** The layout version this package writes. Older documents are read and brought up to date. */
const layoutVersion = 3;

/** The filter operators that match text, which only text columns take. */
const textFilterOps: readonly FilterOp[] = ["contains", "not_contains", "starts_with", "ends_with"];

const comparisons = ["gt", "ge", "lt", "le", "eq", "ne"] as const;

const filterSchema = z.strictObject({
  /** The column tested. */
  column: name,
  /** The operator, such as `eq`, `in`, `contains` or `is_null`. */
  op: z.enum(filterOps),
  /** The operand of an operator that takes one value. */
  value: scalar.default(null),
  /** The operands of `in` and `not_in`. */
  values: z.array(scalar).default([]),
  /** More columns tested beside `column`: the filter passes when it holds in any, as a search does. */
  columns: z.array(name).default([]),
});

const sortSchema = z.strictObject({
  /** The column sorted by. */
  column: name,
  /** Whether the largest comes first; the smallest does by default. */
  descending: z.boolean().default(false),
});

const groupSortSchema = z.strictObject({
  /** Groups by their key, or by a measure, by its index among the measures. */
  by: z.union([z.literal("key"), z.strictObject({ measure: count })]).default("key"),
  /** Whether the largest come first. */
  descending: z.boolean().default(false),
});

const havingSchema = z.strictObject({ measure: count, op: z.enum(comparisons), value: z.number() });

const topNSchema = z.strictObject({
  // oxlint-disable-next-line eslint/id-length -- `n` is the layout's JSON field, as parallax-protocol's Rust names it.
  n: count,
  /** The measure, by its index among the measures, that ranks the groups. */
  measure: count,
  /** Whether the largest are kept, or the smallest. */
  largest: z.boolean().default(true),
  /** Whether the rest are summed in an Other row. */
  other: z.boolean().default(true),
});

const expandedSchema = z.strictObject({ path: z.array(scalar), expanded: z.boolean() });

/** How a text column's values are ordered: by name, a listed order, or another column's smallest value. */
const listedValues = z.array(z.string());
const orderSchema = z.union([
  z.enum(["text", "tenor", "rating"]),
  z.strictObject({ values: listedValues }),
  z.strictObject({ by: name }),
]);

/** A layout document's fields. Unknown ones are errors, as in Rust. */
const layoutFields = z.strictObject({
  /** The layout's version, `layoutVersion` in what this package writes. Older versions are read and brought up to
   * date. */
  version: z.int().min(0).max(layoutVersion).optional(),
  /** The dataset the view reads. A component's or `useView`'s layout may leave it empty, since its dataset names it;
   * when both are given they must agree. */
  dataset: z.string().default(""),
  /** The dataset's parameters. Vestigial: the engine still reads them, but no table in the browser has parameters, so
   * views name a dataset alone. */
  parameters: z.record(z.string(), z.string()).default({}),
  /** The columns of a flat view, in order; every column when empty. */
  columns: z.array(name).default([]),
  /** The row groups, outermost first: a grid's groups, or a pivot's rows. */
  group_by: z.array(name).default([]),
  /** The column groups of a pivot: each value of these columns heads its own columns of the measures. */
  split_by: z.array(name).default([]),
  /** The measures of a grouped view, each an aggregate of a column, such as the sum of `market_value_usd`. */
  measures: z.array(measureSchema).default([]),
  /** The row filters, such as `{ column: "ticker", op: "eq", value: "UST10Y" }`. */
  filters: z.array(filterSchema).default([]),
  /** The sorts of a flat view, the first deciding first. */
  sort: z.array(sortSchema).default([]),
  /** How groups are ordered among their siblings: by their key, by default, or by a measure. */
  group_sort: groupSortSchema.default({ by: "key", descending: false }),
  /** Filters on the groups' measures, such as the groups whose sum passes a value. */
  having: z.array(havingSchema).default([]),
  /** Keeps the N largest or smallest groups among each set of siblings, by a measure, with an Other row for the rest
   * unless `other` is false. */
  top_n: topNSchema.nullable().default(null),
  /** How many levels of groups open by default; none unless set. */
  expand_depth: count.default(0),
  /** The groups the user opened or closed, each by its values from the outermost level. */
  expanded: z.array(expandedSchema).default([]),
  /** Display formats by source column, in place of the API's; a measure takes its column's unless it sets its own. */
  formats: z.record(name, formatSchema).default({}),
  /** Column widths in CSS pixels, as the user set them, by source column, and `__tree` for a grouped view's group
   * column. A pivot's measures hold their own `width`. The engine ignores them. */
  column_widths: z.record(z.string(), width).default({}),
  /** Draws the view as a chart: its kind, columns and axis, which `<Chart>` reads. */
  chart: chartSchema.nullable().default(null),
  /** Text a row must hold, ignoring case, in one of the searched columns, as well as pass the filters: a flat view's
   * text columns, or a pivot's group and column-group columns. Empty searches nothing. */
  search: z.string().default(""),
  /** Columns of a flat or detail view kept at the left while the rest scroll, in order; they come first, whatever
   * `columns` says. */
  pinned: z.array(name).default([]),
  /** Header text by source column; a column without one shows its name. An export's headers and a chart's legend take
   * them too. A measure holds its own `title`. */
  titles: z.record(name, z.string()).default({}),
  /** The totals row of a flat or detail view: at most one measure of each column, such as its sum. */
  totals: z.array(measureSchema).default([]),
  /** Groups by `group_by` with the rows under them, in `sort` order and with `columns`, as a grid does, rather than as
   * a pivot of measures. */
  detail: z.boolean().default(false),
  /** How text columns' values are ordered, by column: `"tenor"` by length, `"rating"` best first, `{ values }` as
   * listed, or `{ by }` by another column's smallest value. The Rust leaves them out of a layout that sets none, so
   * there is no default. */
  orders: z.record(name, orderSchema).optional(),
  ...cellFields,
});

/** A complete layout, with every default filled in. */
type Layout = Omit<z.output<typeof layoutFields>, "version"> & {
  /** The layout's version: always this package's. */
  version: typeof layoutVersion;
};
/** A layout as written by hand: every field may be left out, and a measure names its column unless it counts rows. */
type LayoutInput = Omit<z.input<typeof layoutFields>, "measures" | "totals"> & {
  /** The measures of a grouped view, each an aggregate of the column it names, such as the sum of
   * `market_value_usd`, or `count_all`, which counts the rows and names none. */
  measures?: LayoutMeasureInput[] | undefined;
  /** The totals row of a flat or detail view: at most one measure of each column, such as its sum. A total sits under
   * its column, whose title and width it takes. */
  totals?: TotalInput<LayoutMeasureInput>[] | undefined;
};
/** A measure as a total: it has no title or width of its own. */
type TotalInput<TMeasure> = TMeasure extends unknown ? Omit<TMeasure, "title" | "width"> : never;
/** One filter of a layout. */
type LayoutFilter = z.output<typeof filterSchema>;
/** A display format. */
type LayoutFormat = z.output<typeof formatSchema>;
/** A JSON scalar in a filter or group path. */
type LayoutScalar = z.output<typeof scalar>;
/** How a text column's values are ordered. */
type LayoutOrder = z.output<typeof orderSchema>;

/** The start of the key a measure's width had in `column_widths` before version 3, then its position. */
const measureWidthPrefix = "__measure:";

/** `layout`, from before version 3, with what it says of its measures moved onto them: a title was kept under the
 * measure's header, such as `sum(par)`, and a width under its position, as `__measure:0`. */
function withMeasuresOwn<TLayout extends Omit<Layout, "version">>(layout: TLayout): TLayout {
  const { column_widths: widths, titles } = layout;
  const headers = new Set(layout.measures.map((measure) => measureHeader(measure)));
  return {
    ...layout,
    column_widths: Object.fromEntries(
      Object.entries(widths).filter(([key]) => !key.startsWith(measureWidthPrefix)),
    ),
    measures: layout.measures.map((measure, index) => ({
      ...measure,
      title: measure.title ?? titles[measureHeader(measure)] ?? null,
      width: measure.width ?? widths[`${measureWidthPrefix}${String(index)}`] ?? null,
    })),
    titles: Object.fromEntries(Object.entries(titles).filter(([key]) => !headers.has(key))),
  };
}

/** The schema of a layout document, which brings an older one up to date. One with no version may be of any. */
const layoutSchema = layoutFields.transform(({ version, ...layout }): Layout => ({
  version: layoutVersion,
  ...(version === layoutVersion ? layout : withMeasuresOwn(layout)),
}));

/** Reads and checks a layout from any source, filling in defaults. Throws a `ZodError` that says what is wrong. */
function parseLayout(value: unknown): Layout {
  return layoutSchema.parse(value);
}

/** The result of checking a layout: the layout with its defaults, or what is wrong with it. */
type LayoutCheck =
  | { readonly ok: true; readonly layout: Layout }
  | { readonly ok: false; readonly error: string };

/** Where in a layout an issue is, as code writes it: `measures[0].column`. */
function placeOf(path: readonly PropertyKey[]): string {
  let place = "";
  for (const key of path) {
    if (typeof key === "number") {
      place = `${place}[${String(key)}]`;
    } else {
      place = place === "" ? String(key) : `${place}.${String(key)}`;
    }
  }
  return place;
}

/** What is wrong with a layout, as one `ERROR` line: each issue at its place, the last ending in what to write. */
function problemLine(error: z.ZodError): string {
  const issues = error.issues.map((issue) => {
    const place = placeOf(issue.path);
    return `${place === "" ? "" : ` at ${place}`}: ${issue.message}`;
  });
  return `ERROR The layout is not valid${issues.join(";")}`.replaceAll(/\s*\n\s*/gu, " ");
}

/** Checks a layout from any source, filling in defaults, and describes any problem as one `ERROR` line, such as
 * `ERROR The layout is not valid at measures[0]: count needs a column, …` for a count that names no column. */
function checkLayout(value: unknown): LayoutCheck {
  const result = layoutSchema.safeParse(value);
  return result.success
    ? { layout: result.data, ok: true }
    : { error: problemLine(result.error), ok: false };
}

export { filterOps } from "./scalars.ts";
export type { FilterOp } from "./scalars.ts";
export { aggregates, measureOf, showAs } from "./measure.ts";
export type {
  ColumnAggregate,
  LayoutMeasure,
  LayoutMeasureInput,
  MeasureDraft,
} from "./measure.ts";
export { checkLayout, layoutSchema, layoutVersion, parseLayout, textFilterOps };
export type {
  Layout,
  LayoutCheck,
  LayoutFilter,
  LayoutFormat,
  LayoutInput,
  LayoutOrder,
  LayoutScalar,
};
