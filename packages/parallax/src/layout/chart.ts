/* A layout's chart: what it draws, mirroring parallax-protocol's Rust types as the rest of the layout does. */

import { z } from "zod";

import { name } from "./scalars.ts";

/**
 * What a chart draws. Bar charts, heatmaps, pies and waterfalls draw the layout's grouped view; the engine reduces
 * the others.
 */
const chartKinds = [
  "line",
  "area",
  "bar",
  "scatter",
  "heatmap",
  "histogram",
  "pie",
  "waterfall",
] as const;

/** Chart kinds that draw the layout's grouped view, rather than the engine's reduction to the plot's pixels. */
const groupedKinds: ReadonlySet<(typeof chartKinds)[number]> = new Set([
  "bar",
  "heatmap",
  "pie",
  "waterfall",
]);

const chartSchema = z.strictObject({
  /** What it draws: a line, area, bar, scatter, heatmap, histogram, pie or waterfall chart. */
  kind: z.enum(chartKinds),
  /** The column along the x axis: a date, a time, a tenor, a number or a category. */
  x: z.string().default(""),
  /** The columns drawn against the left axis, a series each. */
  y: z.array(name).default([]),
  /** The columns a line or area chart draws against a right axis of their own; another kind, which has one value
   * axis, says so in place of its plot. */
  y_right: z.array(name).default([]),
  /** A column whose values split each y column into a series per value, such as a curve per date. */
  series: name.nullable().default(null),
  /** How the x axis spaces its points: by value or by tenor. */
  axis: z.enum(["value", "tenor"]).default("value"),
  /** Whether the left axis of a line, area, scatter or histogram chart is logarithmic. */
  log_y: z.boolean().default(false),
  /** Whether a bar chart's series stack; another kind says it does not stack, in place of its plot. */
  stacked: z.boolean().default(false),
  /** Whether a bar chart's bars run across. */
  horizontal: z.boolean().default(false),
  /** The x range shown, as the x axis's numbers, which zooming and panning record; everything when null. */
  range: z.strictObject({ from: z.number(), to: z.number() }).nullable().default(null),
  /**
   * The series hidden from the legend. A line or area chart's series by its key: the series column's value on a chart
   * of one column, the column's name for a series not split, and the column and the value, a space between, on a
   * chart of several columns split by series; a legend label still hides its series.
   */
  hidden: z.array(z.string()).default([]),
  /** Whether series are drawn as their change from the first point shown, to compare them. */
  compare: z.boolean().default(false),
  /** A column of events, such as dividends, marked along the x axis where it has a value. */
  events: name.nullable().default(null),
  /** A pie is a ring, with the total in the middle, unless this is off. */
  donut: z.boolean().default(true),
  /** Values on bars and shares on slices, where they fit, unless this is off. */
  labels: z.boolean().default(true),
  /** The column sizing a scatter's dots. */
  size: name.optional(),
  /** The column naming each dot, which a click selects by. */
  id: name.optional(),
  /** More columns the tooltip lists. */
  tooltip: z.array(name).optional(),
  /** The API's fitted curve, drawn as a line through the dots. */
  fit: name.optional(),
  /** How a tenor axis spaces tenors: the standard ones a step apart, or by length. */
  tenor_spacing: z.enum(["even", "length"]).optional(),
  /** Whether the left value axis is upside down, for yields. */
  reverse_y: z.boolean().optional(),
  /** Whether the right axis is upside down. */
  reverse_y_right: z.boolean().optional(),
  /** Which colour a rise takes: the gain's, or the loss's, as for a yield. */
  rising: z.enum(["gain", "loss"]).optional(),
});

/** A chart of a layout. */
type LayoutChart = z.output<typeof chartSchema>;

export { chartKinds, chartSchema, groupedKinds };
export type { LayoutChart };
