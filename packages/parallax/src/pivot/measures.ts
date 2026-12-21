/* Edits to a pivot's measures, as pure functions. Sorts, filters on measures, top-N and widths name a measure by its
 * position, so removing or moving one renumbers them: removing a measure drops what named it, and moving one carries
 * its sort, filters and width with it. */

import { measureHeader, measureOf, measureOfWidthKey, measureWidthKey } from "#layout/layout.ts";
import type {
  ColumnAggregate,
  Layout,
  LayoutFormat,
  LayoutMeasure,
  MeasureDraft,
} from "#layout/layout.ts";

/** Where each old position went: the new position, or null for a measure removed. */
type Renumbering = (old: number) => number | null;

/** The percentile a new percentile measure takes: the median. */
const defaultPercentile = 0.5;

/** A measure of `column` with every other field at its default. */
function measure(aggregate: ColumnAggregate, column: string): LayoutMeasure {
  return {
    aggregate,
    column,
    format: null,
    percentile: aggregate === "percentile" ? defaultPercentile : null,
    show_as: "value",
    unit_column: null,
    weight: null,
  };
}

/** A count of the rows, with every other field at its default. */
const rowCount: LayoutMeasure = {
  aggregate: "count_all",
  column: null,
  format: null,
  percentile: null,
  show_as: "value",
  unit_column: null,
  weight: null,
};

/** Moves the item at `index` by `delta` places, or leaves the list as it is when it would leave the list. */
function moved<TItem>(items: readonly TItem[], index: number, delta: number): readonly TItem[] {
  const target = index + delta;
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) {
    return items;
  }
  const out = [...items];
  const [item] = out.splice(index, 1);
  if (item !== undefined) {
    out.splice(target, 0, item);
  }
  return out;
}

/** The groups' sort after renumbering: by key when its measure went, keeping a sort by key as it was. */
function renumberedSort(layout: Layout, at: Renumbering): Layout["group_sort"] {
  const { by, descending } = layout.group_sort;
  const sortedBy = by === "key" ? null : at(by.measure);
  if (sortedBy === null) {
    return { by: "key", descending: by === "key" ? descending : false };
  }
  return { by: { measure: sortedBy }, descending };
}

/** The column widths after renumbering: a removed measure's width goes, and the others move with their measures. */
function renumberedWidths(layout: Layout, at: Renumbering): Layout["column_widths"] {
  const widths: Record<string, number> = {};
  for (const [key, width] of Object.entries(layout.column_widths)) {
    const old = measureOfWidthKey(key);
    const now = old === null ? null : at(old);
    if (old === null) {
      widths[key] = width;
    } else if (now !== null) {
      widths[measureWidthKey(now)] = width;
    }
  }
  return widths;
}

/** The layout with `measures`, after reordering or removing: `from[old]` is each old measure's new position. */
function renumber(
  layout: Layout,
  measures: readonly LayoutMeasure[],
  from: readonly (number | null)[],
): Layout {
  const at: Renumbering = (old) => from[old] ?? null;
  const topMeasure = layout.top_n === null ? null : at(layout.top_n.measure);
  return {
    ...layout,
    column_widths: renumberedWidths(layout, at),
    group_sort: renumberedSort(layout, at),
    having: layout.having.flatMap((having) => {
      const now = at(having.measure);
      return now === null ? [] : [{ ...having, measure: now }];
    }),
    measures: [...measures],
    top_n:
      layout.top_n === null || topMeasure === null
        ? null
        : { ...layout.top_n, measure: topMeasure },
  };
}

/** Each measure's header before an edit, and the same measure's after it, null for a measure removed. */
type Headers = readonly (readonly [string, string | null])[];

/** The titles after an edit of the measures: a title of a header no measure has any more moves to the header its
 * measure has now, unless that one has a title already, and otherwise goes, since the engine refuses a title that
 * names no column. */
function retitled(titles: Layout["titles"], headers: Headers): Layout["titles"] {
  const kept = new Set(headers.flatMap(([, now]) => (now === null ? [] : [now])));
  const gone = headers.filter(([was]) => !kept.has(was) && titles[was] !== undefined);
  const goneKeys = new Set(gone.map(([was]) => was));
  const carried = gone.flatMap(([was, now]) =>
    now === null || titles[now] !== undefined ? [] : [[now, titles[was] ?? ""] as const],
  );
  return {
    ...Object.fromEntries(Object.entries(titles).filter(([key]) => !goneKeys.has(key))),
    ...Object.fromEntries(carried),
  };
}

/** Adds a measure at the end. */
function addMeasure(layout: Layout, added: LayoutMeasure): Layout {
  return { ...layout, measures: [...layout.measures, added] };
}

/** Removes the measure at `index`, with the sorts, filters, widths and title that named it. */
function removeMeasure(layout: Layout, index: number): Layout {
  const from = layout.measures.map((_measure, old) => {
    if (old === index) {
      return null;
    }
    return old < index ? old : old - 1;
  });
  const headers = layout.measures.map((kept, old) => {
    const header = measureHeader(kept);
    return [header, old === index ? null : header] as const;
  });
  return {
    ...renumber(
      layout,
      layout.measures.filter((_measure, old) => old !== index),
      from,
    ),
    titles: retitled(layout.titles, headers),
  };
}

/** A header written as the engine names a measure: `sum(par)`, `p99.5(spread)`, `wmean(ytm by market_value)` or
 * `count(*)`, then how it is shown, as `sum(par) % of total`. */
const headerShape =
  /^[a-z][a-z0-9._]*\((?<inner>.*)\)(?: % of (?:total|column|row|parent)| running total)?$/u;

/** Whether `key` is the header of one of `measures`, or written as one of a measure of one of their columns. */
function namesMeasure(key: string, measures: Layout["measures"]): boolean {
  if (measures.some((kept) => measureHeader(kept) === key)) {
    return true;
  }
  const inner = headerShape.exec(key)?.groups?.["inner"];
  if (inner === undefined) {
    return false;
  }
  return measures.some(
    ({ column }) => inner === "*" || inner === column || inner.startsWith(`${column ?? ""} by `),
  );
}

/** The titles once `measures` are the only measures left: those of columns and of these. The engine refuses a title
 * that names neither. */
function titlesWith(layout: Layout, measures: Layout["measures"]): Layout["titles"] {
  const headers = new Set(measures.map((kept) => measureHeader(kept)));
  return Object.fromEntries(
    Object.entries(layout.titles).filter(
      ([key]) => headers.has(key) || !namesMeasure(key, layout.measures),
    ),
  );
}

/** Removes every measure, with the sorts, filters, widths and titles that named them. */
function withoutMeasures(layout: Layout): Layout {
  return { ...renumber(layout, [], []), titles: titlesWith(layout, []) };
}

/** Moves the measure at `index` up (`-1`) or down (`1`), or by more places. */
function moveMeasure(layout: Layout, index: number, delta: number): Layout {
  const order = moved(
    layout.measures.map((_measure, old) => old),
    index,
    delta,
  );
  if (order.every((old, now) => old === now)) {
    return layout;
  }
  const from = layout.measures.map((_measure, old) => order.indexOf(old));
  const measures = order.flatMap((old) => {
    const kept = layout.measures[old];
    return kept === undefined ? [] : [kept];
  });
  return renumber(layout, measures, from);
}

/** Replaces fields of the measure at `index`, unless they leave an aggregate that reads a column without one. A title
 * of its header follows it to the header it has now. */
function updateMeasure(layout: Layout, index: number, patch: Partial<MeasureDraft>): Layout {
  const measures = layout.measures.map((kept, at) =>
    at === index ? (measureOf({ ...kept, ...patch }) ?? kept) : kept,
  );
  const headers = layout.measures.map(
    (kept, at) => [measureHeader(kept), measureHeader(measures[at] ?? kept)] as const,
  );
  return { ...layout, measures, titles: retitled(layout.titles, headers) };
}

/** A format with every part at its default, which shows a measure as its column does. */
const plainFormat: LayoutFormat = {
  abbreviate: null,
  decimals: null,
  negative: "minus",
  percent: false,
  precision: "seconds",
  thousands: null,
  zone: null,
};

/** A format's parts. */
const formatParts = [
  "abbreviate",
  "decimals",
  "negative",
  "percent",
  "precision",
  "thousands",
  "zone",
] as const satisfies readonly (keyof LayoutFormat)[];

/** Whether a format is the plain one in every part: the fixed-income styles, which a plain format leaves out, unset
 * too, or basis points off. */
function isPlain(format: LayoutFormat): boolean {
  return (
    formatParts.every((part) => format[part] === plainFormat[part]) &&
    format.bps !== true &&
    format.suffixes === undefined &&
    format.thirty_seconds === undefined
  );
}

/** Changes parts of a measure's display format; with every part back at its default, the measure has none. */
function withMeasureFormat(layout: Layout, index: number, patch: Partial<LayoutFormat>): Layout {
  const current = layout.measures[index];
  if (current === undefined) {
    return layout;
  }
  const format: LayoutFormat = { ...(current.format ?? plainFormat), ...patch };
  return updateMeasure(layout, index, { format: isPlain(format) ? null : format });
}

/** Sorts a pivot's groups by measure `index`, largest first when descending, or by their keys again for null. */
function withMeasureSort(layout: Layout, index: number, descending: boolean | null): Layout {
  return {
    ...layout,
    group_sort:
      descending === null
        ? { by: "key", descending: false }
        : { by: { measure: index }, descending },
  };
}

/** Whether a pivot's groups are sorted by measure `index`: largest first, smallest first, or not by it. */
function measureSort(layout: Layout, index: number): "descending" | "ascending" | null {
  const { by, descending } = layout.group_sort;
  if (by === "key" || by.measure !== index) {
    return null;
  }
  return descending ? "descending" : "ascending";
}

export {
  addMeasure,
  defaultPercentile,
  measure,
  measureSort,
  moved,
  moveMeasure,
  removeMeasure,
  rowCount,
  titlesWith,
  updateMeasure,
  withMeasureFormat,
  withMeasureSort,
  withoutMeasures,
};
