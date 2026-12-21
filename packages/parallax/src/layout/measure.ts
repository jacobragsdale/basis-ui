/* A layout's measures, each an aggregate of a column or a count of the rows, and the display format a measure or a
 * column takes. They mirror `parallax-protocol`'s Rust types, as the rest of the layout does, and check what the Rust
 * leaves to the engine: every aggregate but `count_all` names the column it reads. */

import { z } from "zod";

import { name, width } from "./scalars.ts";

// The engine's bound, as the Rust types state it.
const maxDecimals = 30;

const formatSchema = z.strictObject({
  /** Digits after the decimal point, at most 30. Unset, the column's type decides: a decimal's scale, none for an
   * integer, one when abbreviating, and two otherwise. */
  decimals: z.int().min(0).max(maxDecimals).nullable().default(null),
  /** Whether thousands are grouped with commas; they are unless it is false. */
  thousands: z.boolean().nullable().default(null),
  /** Multiplies a fraction by 100 and writes `%`: 0.0525 is `5.25%`. */
  percent: z.boolean().default(false),
  /** Divides by a thousand, a million or a billion and writes `K`, `M` or `B`, or as `suffixes` says. */
  abbreviate: z.enum(["thousands", "millions", "billions"]).nullable().default(null),
  // Roadmap step 2.8's styles. The Rust leaves them out of a format that does not set them, so they have no default.
  /** How an abbreviation is written: `amount`'s `K`, `M` and `B`, or `par`'s `M`, `MM` and `BN`, as bond markets do. */
  suffixes: z.enum(["amount", "par"]).optional(),
  /** Writes a rate, a fraction, in basis points: 0.0025 is `25 bp`. */
  bps: z.boolean().optional(),
  /** Writes a price in 32nds, such as `99-16+`, to its finest step: a 32nd, or a half, quarter or eighth of one. */
  thirty_seconds: z.enum(["thirty_seconds", "halves", "quarters", "eighths"]).optional(),
  /** How a negative number is written: with a minus sign, by default, or in parentheses. */
  negative: z.enum(["minus", "parentheses"]).default("minus"),
  /** The IANA zone instants are shown in; New York unless set. */
  zone: z.string().nullable().default(null),
  /** The sub-second digits instants show; whole seconds unless set. */
  precision: z.enum(["seconds", "milliseconds", "microseconds"]).default("seconds"),
});

/** The aggregates a measure can use. */
const aggregates = [
  "count",
  "count_all",
  "sum",
  "mean",
  "weighted_mean",
  "min",
  "max",
  "first",
  "last",
  "distinct_count",
  "variance",
  "std_dev",
  "median",
  "percentile",
] as const;

/** How a measure can be shown. */
const showAs = [
  "value",
  "percent_of_grand_total",
  "percent_of_column_total",
  "percent_of_row_total",
  "percent_of_parent",
  "running_total",
] as const;

/** An aggregate of a column's values: every one but `count_all`, which counts the rows. */
type ColumnAggregate = Exclude<(typeof aggregates)[number], "count_all">;

/** A measure's fields as written, before its column is checked against its aggregate. */
const measureFields = z.strictObject({
  /** The column aggregated, which every aggregate but `count_all` needs; none for `count_all`, which counts the rows. */
  column: name.nullable().default(null),
  /** The aggregate, such as `sum`, `mean`, `weighted_mean` or `percentile`. */
  aggregate: z.enum(aggregates),
  /** The percentile, from 0 to 1, for `percentile`: 0.5 is the median. */
  percentile: z.number().min(0).max(1).nullable().default(null),
  /** The weight column, for `weighted_mean`, such as market value for a yield. */
  weight: name.nullable().default(null),
  /** A column naming each row's unit, such as its currency: a group whose rows mix units says so, not a value. */
  unit_column: name.nullable().default(null),
  /** How the value is shown: itself, by default, a share of a total or of its parent group, or a running total. */
  show_as: z.enum(showAs).default("value"),
  /** The display format, in place of the one taken from the column's. */
  format: formatSchema.nullable().default(null),
  /** The header text of the measure's columns in a pivot, its export and a chart's legend, such as `Market value`. */
  title: z.string().nullable().default(null),
  /** The width of the measure's columns in a pivot, in CSS pixels, as the user set it. The engine ignores it. */
  width: width.nullable().default(null),
});

/** The fields every measure has beside its aggregate and column. */
type MeasureRest = Omit<z.output<typeof measureFields>, "aggregate" | "column">;

/** One measure of a layout: an aggregate of the column it names, or `count_all`, which counts the rows and needs no
 * column. The engine refuses any other aggregate without a column, so the type does too. */
type LayoutMeasure =
  | (MeasureRest & { aggregate: "count_all"; column: string | null })
  | (MeasureRest & { aggregate: ColumnAggregate; column: string });

/** The fields every measure as written has beside its aggregate and column. */
type MeasureRestInput = Omit<z.input<typeof measureFields>, "aggregate" | "column">;

/** One measure as written by hand: `{ aggregate: "sum", column: "market_value_usd" }`, or `{ aggregate: "count_all" }`
 * for the rows. A `count` counts the values a column holds, and names it. */
type LayoutMeasureInput =
  | (MeasureRestInput & { aggregate: "count_all"; column?: string | null })
  | (MeasureRestInput & { aggregate: ColumnAggregate; column: string });

/** A measure being edited, as the pivot's settings edit one: any aggregate, with or without a column. */
type MeasureDraft = MeasureRest & { aggregate: (typeof aggregates)[number]; column: string | null };

/** The measure `draft` makes, or null for an aggregate that reads a column and is given none. */
function measureOf(draft: MeasureDraft): LayoutMeasure | null {
  const { aggregate, column } = draft;
  if (aggregate === "count_all") {
    return { ...draft, aggregate };
  }
  return column === null ? null : { ...draft, aggregate, column };
}

/** The aggregates' names in the engine's headers, where they differ from the layout's. */
const headerNames: Partial<Record<(typeof aggregates)[number], string>> = {
  distinct_count: "distinct",
  std_dev: "stddev",
  variance: "var",
  weighted_mean: "wmean",
};

/** How each way of showing a measure follows its header. */
const headerEnds: Record<(typeof showAs)[number], string> = {
  percent_of_column_total: " % of column",
  percent_of_grand_total: " % of total",
  percent_of_parent: " % of parent",
  percent_of_row_total: " % of row",
  running_total: " running total",
  value: "",
};

/** A percentile's name in a header, as the engine writes it: 0.95 is `p95` and 0.995 is `p99.5`. Both write a number
 * by its shortest digits, except one under a millionth of a percent, which JavaScript writes with an exponent. */
function percentileName(percentile: number | null): string {
  return `p${String((percentile ?? 0) * 100)}`;
}

/** A measure's header as the engine names it, and as a layout's `titles` keyed it before version 3: `sum(par)`,
 * `p95(spread)`, `wmean(ytm by market_value)` or `count(*)`, then how it is shown, as `sum(par) % of total`. It mirrors
 * the Rust `Measure::label`. */
function measureHeader(measure: LayoutMeasure): string {
  const { aggregate, column, weight, show_as: shownAs } = measure;
  const end = headerEnds[shownAs];
  if (aggregate === "count_all" || column === null) {
    return `count(*)${end}`;
  }
  const named =
    aggregate === "percentile"
      ? percentileName(measure.percentile)
      : (headerNames[aggregate] ?? aggregate);
  const read = aggregate === "weighted_mean" && weight !== null ? `${column} by ${weight}` : column;
  return `${named}(${read})${end}`;
}

/** A measure, its column checked against its aggregate: a layout from storage or a link is checked as one written in
 * TypeScript is, and one with no column is refused with the fix, which `checkLayout` puts in its `ERROR` line. */
const measureSchema = measureFields.transform((measure, context): LayoutMeasure => {
  const made = measureOf(measure);
  if (made !== null) {
    return made;
  }
  const { aggregate } = measure;
  context.issues.push({
    code: "custom",
    input: measure,
    message: `${aggregate} needs a column, the one whose values it reads: name it, as { aggregate: "${aggregate}", column: "market_value" }, or count the rows with { aggregate: "count_all" }`,
  });
  return z.NEVER;
});

export { aggregates, formatSchema, measureHeader, measureOf, measureSchema, showAs };
export type { ColumnAggregate, LayoutMeasure, LayoutMeasureInput, MeasureDraft };
