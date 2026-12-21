/* The names a user reads for columns, groups and measures: a layout's own title, or else the column's name made
 * readable, as the engine heads a grid's columns. The headers, the menus, the chips and the pivot's settings all say
 * them, and the grid sends the measures' to the engine as titles, so that an export says them too. */

import { measureHeader } from "#layout/layout.ts";
import type { Layout, LayoutMeasure } from "#layout/layout.ts";

import { label } from "./labels.ts";

/** Words written in capitals, or as a desk writes them. */
const abbreviations: ReadonlyMap<string, string> = new Map([
  ["pnl", "P&L"],
  ...[
    "id",
    "ytm",
    "ytw",
    "dv01",
    "cs01",
    "ir01",
    "cusip",
    "isin",
    "figi",
    "oas",
    "nav",
    "fx",
    "otc",
    "cds",
    "sofr",
    "ccy",
  ].map((word) => [word, word.toUpperCase()] as const),
]);

/** Trailing words that name a unit, written in brackets. */
const units: ReadonlyMap<string, string> = new Map([
  ["bp", "bp"],
  ["bps", "bp"],
  ["local", "local"],
  ["pct", "%"],
  ...["usd", "eur", "gbp", "jpy", "chf", "cad", "aud", "utc"].map(
    (word) => [word, word.toUpperCase()] as const,
  ),
]);

/** A column's name made readable, as the engine's `titles::readable` makes it: `market_value_usd` is `Market value
 * (USD)`. A name already written for reading, with a capital or a space, is kept. */
function readable(name: string): string {
  if (/[\p{Uppercase} ]/u.test(name)) {
    return name;
  }
  const words = name.split("_").filter((word) => word !== "");
  const unit = words.length > 1 ? units.get(words.at(-1) ?? "") : undefined;
  const text = (unit === undefined ? words : words.slice(0, -1))
    .map((word) => abbreviations.get(word) ?? word)
    .join(" ")
    .replace(/^./u, (first) => first.toUpperCase());
  return unit === undefined ? text : `${text} (${unit})`;
}

/** What `column` is called. */
function columnTitle(layout: Layout, column: string): string {
  return layout.titles[column] ?? readable(column);
}

/** What the group column is called: the levels it groups by, outermost first. */
function groupTitle(layout: Layout | null): string {
  return layout === null || layout.group_by.length === 0
    ? "Group"
    : layout.group_by.map((column) => columnTitle(layout, column)).join(" › ");
}

/** A percentile's name, such as `P95`, without the digits a double's arithmetic adds. */
function percentileName(percentile: number | null): string {
  return percentile === null ? label("percentile") : `P${String(+(percentile * 100).toFixed(9))}`;
}

/** What a measure is called: its title, or how it is computed and shown, such as `Sum of Daily P&L (USD)` or
 * `Weighted mean of YTM by Par, % of total`. */
function measureTitle(layout: Layout, measure: LayoutMeasure): string {
  const title = layout.titles[measureHeader(measure)];
  if (title !== undefined) {
    return title;
  }
  const { aggregate, column, percentile, show_as: shownAs, weight } = measure;
  const shown = shownAs === "value" ? "" : `, ${label(shownAs).toLowerCase()}`;
  if (aggregate === "count_all" || column === null) {
    return `${label("count_all")}${shown}`;
  }
  const how = aggregate === "percentile" ? percentileName(percentile) : label(aggregate);
  const by = weight === null ? "" : ` by ${columnTitle(layout, weight)}`;
  return `${how} of ${columnTitle(layout, column)}${by}${shown}`;
}

/** The layout's titles, with one for each measure, which the engine otherwise heads as `sum(daily_pnl_usd)`. */
function withMeasureTitles(layout: Layout): Layout["titles"] {
  return {
    ...layout.titles,
    ...Object.fromEntries(
      layout.measures.map((measure) => [measureHeader(measure), measureTitle(layout, measure)]),
    ),
  };
}

export { columnTitle, groupTitle, measureTitle, readable, withMeasureTitles };
