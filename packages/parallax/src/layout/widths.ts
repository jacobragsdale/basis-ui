/* A layout's widths, wherever it keeps them: its columns' under their names, its group column's under `__tree`, and
 * each of its measures' on the measure. The grid sizes its columns by one record of them all. */

import type { Layout } from "./layout.ts";

/** Widths in CSS pixels: a column's under its name, the group column's under `treeWidthKey`, and a measure's under
 * `measureWidthKey`. */
type Widths = Readonly<Record<string, number>>;

/** The key of the group column's width. */
const treeWidthKey = "__tree";

/** The key of the width of the measure at `index`, which no column name is expected to be. */
function measureWidthKey(index: number): string {
  return `__measure:${String(index)}`;
}

/** Every width the layout holds. */
function widthsOf(layout: Layout): Widths {
  const own = layout.measures.flatMap(({ width }, index) =>
    width === null ? [] : [[measureWidthKey(index), width] as const],
  );
  return { ...layout.column_widths, ...Object.fromEntries(own) };
}

/** The layout with `widths` in place of what it held for the same columns and measures. */
function withWidths(layout: Layout, widths: Widths): Layout {
  const measures = layout.measures.map((measure, index) => ({
    ...measure,
    width: widths[measureWidthKey(index)] ?? measure.width,
  }));
  const keys = new Set(measures.map((_measure, index) => measureWidthKey(index)));
  const columns = Object.entries(widths).filter(([key]) => !keys.has(key));
  return {
    ...layout,
    column_widths: { ...layout.column_widths, ...Object.fromEntries(columns) },
    measures,
  };
}

/** The layout with every width forgotten, as what the engine computes from is, which reads none. */
function withoutWidths(layout: Layout): Layout {
  return {
    ...layout,
    column_widths: {},
    measures: layout.measures.map((measure) => ({ ...measure, width: null })),
  };
}

export { measureWidthKey, treeWidthKey, widthsOf, withoutWidths, withWidths };
export type { Widths };
