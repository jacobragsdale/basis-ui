/* Where a chart's marks can be hit, indexed once a model, so that the pointer's every move looks only at the marks near
 * it: a heatmap's thousands of cells, a candle chart's hundreds of candles and a scatter's thousands of dots. Each
 * query gives the marks, or dots, whose hit area may hold the pointer, in their order in the model, so the nearest is
 * chosen, ties and all, as a walk over every mark would choose it. */

import type { DotsMark } from "./model-dots.ts";
import type { ChartModel, Mark } from "./model-types.ts";

/** A bucket's side, in pixels. */
const bucketPx = 16;
/** Below this many marks, or dots in a series, a walk over them all costs less than an index. */
const fewMarks = 64;
const fewDots = 500;
/** The most bucket entries an index takes for each mark, past which, as for marks spanning the plot, it walks them all. */
const entriesPerMark = 64;
/** Buckets are numbered across a span this many wide, so that a row and a column make one number. */
const span = 1_048_576;

/** The marks of a model by bucket: bars and cells by both axes, candles by x alone; slices, which are few, always. */
interface MarkIndex {
  readonly areas: ReadonlyMap<number, readonly number[]>;
  readonly columns: ReadonlyMap<number, readonly number[]>;
  readonly always: readonly number[];
}

const markIndexes = new WeakMap<ChartModel, MarkIndex | null>();
const dotIndexes = new WeakMap<DotsMark, DotIndex>();
const dotMarks = new WeakMap<ChartModel, readonly DotsMark[]>();

/** A model's scatter series, found once, so that a chart of many marks and no dots looks for none on each move. */
function dotsOf(model: ChartModel): readonly DotsMark[] {
  const known = dotMarks.get(model);
  if (known !== undefined) {
    return known;
  }
  const found = model.marks.filter((mark): mark is DotsMark => mark.kind === "dots");
  dotMarks.set(model, found);
  return found;
}

/** The bucket of a coordinate. */
function bucket(value: number): number {
  return Math.floor(value / bucketPx);
}

function keyOf(column: number, row: number): number {
  return column * span + row;
}

/** Adds `value` to the list of `key` in `lists`. */
function add(lists: Map<number, number[]>, key: number, value: number): void {
  const list = lists.get(key);
  if (list === undefined) {
    lists.set(key, [value]);
  } else {
    list.push(value);
  }
}

/** The buckets from `from` to `to`, a mark's hit area along one axis, or none for an area that is no number. */
function bucketsOf(from: number, to: number): readonly [number, number] | null {
  return Number.isFinite(from) && Number.isFinite(to) ? [bucket(from), bucket(to)] : null;
}

/** How many entries the index of `marks` would take, with `slack` pixels of hit area round each. */
function entriesOf(marks: readonly Mark[], slack: number): number {
  let entries = 0;
  for (const mark of marks) {
    if (mark.kind === "rect" || mark.kind === "cell") {
      const { rect } = mark;
      const across = (rect.width + 2 * slack) / bucketPx + 2;
      const down = (rect.height + 2 * slack) / bucketPx + 2;
      entries += Number.isFinite(across * down) ? across * down : 0;
    }
  }
  return entries;
}

/** Indexes a bar's or a cell's hit area by both axes. */
function addArea(
  areas: Map<number, number[]>,
  { rect }: Extract<Mark, { kind: "rect" | "cell" }>,
  { index, slack }: { readonly index: number; readonly slack: number },
): void {
  const across = bucketsOf(rect.x - slack, rect.x + rect.width + slack);
  const down = bucketsOf(rect.y - slack, rect.y + rect.height + slack);
  if (across === null || down === null) {
    return;
  }
  const [left, right] = across;
  const [top, bottom] = down;
  for (let column = left; column <= right; column += 1) {
    for (let row = top; row <= bottom; row += 1) {
      add(areas, keyOf(column, row), index);
    }
  }
}

/** Indexes a candle's hit area by x alone: it reads from anywhere above or below it. */
function addColumn(
  columns: Map<number, number[]>,
  mark: Extract<Mark, { kind: "candle" }>,
  { index, slack }: { readonly index: number; readonly slack: number },
): void {
  const reach = mark.width / 2 + slack;
  const across = bucketsOf(mark.x - reach, mark.x + reach);
  for (let column = across?.[0] ?? 1; column <= (across?.[1] ?? 0); column += 1) {
    add(columns, column, index);
  }
}

/** The marks indexed by bucket. */
function indexOf(marks: readonly Mark[], slack: number): MarkIndex {
  const areas = new Map<number, number[]>();
  const columns = new Map<number, number[]>();
  const always: number[] = [];
  for (const [index, mark] of marks.entries()) {
    if (mark.kind === "rect" || mark.kind === "cell") {
      addArea(areas, mark, { index, slack });
    } else if (mark.kind === "candle") {
      addColumn(columns, mark, { index, slack });
    } else if (mark.kind === "slice") {
      always.push(index);
    }
  }
  return { always, areas, columns };
}

/** The index of `model`'s marks, made once; null for a model with few marks, or marks too large to index. */
function markIndex(model: ChartModel, slack: number): MarkIndex | null {
  const known = markIndexes.get(model);
  if (known !== undefined) {
    return known;
  }
  const { marks } = model;
  const worth = marks.length > fewMarks && entriesOf(marks, slack) <= entriesPerMark * marks.length;
  const index = worth ? indexOf(marks, slack) : null;
  markIndexes.set(model, index);
  return index;
}

/** The marks of `model` whose hit area, `slack` pixels larger than the mark, may hold `(px, py)`, in the model's order;
 * null where the model is not indexed, and every mark must be looked at. */
function marksNear(
  model: ChartModel,
  { px, py, slack }: { readonly px: number; readonly py: number; readonly slack: number },
): readonly number[] | null {
  const index = markIndex(model, slack);
  if (index === null) {
    return null;
  }
  const near = [
    ...(index.areas.get(keyOf(bucket(px), bucket(py))) ?? []),
    ...(index.columns.get(bucket(px)) ?? []),
    ...index.always,
  ];
  return near.toSorted((one, other) => one - other);
}

/** A scatter series' dots by the bucket of their centre, and the largest radius, which bounds where a dot reads. */
interface DotIndex {
  readonly buckets: ReadonlyMap<number, readonly number[]>;
  readonly largest: number;
}

/** A series' dots indexed by the bucket of their centre. */
function indexDots(mark: DotsMark): DotIndex {
  const buckets = new Map<number, number[]>();
  let largest = 0;
  for (let dot = 0; dot < mark.x.length; dot += 1) {
    const [x, y] = [mark.x[dot] ?? Number.NaN, mark.y[dot] ?? Number.NaN];
    if (Number.isFinite(x) && Number.isFinite(y)) {
      add(buckets, keyOf(bucket(x), bucket(y)), dot);
      largest = Math.max(largest, mark.radius[dot] ?? 0);
    }
  }
  return { buckets, largest };
}

/** A series' dot index, made once. */
function dotIndex(mark: DotsMark): DotIndex {
  const known = dotIndexes.get(mark);
  if (known !== undefined) {
    return known;
  }
  const index = indexDots(mark);
  dotIndexes.set(mark, index);
  return index;
}

/** The dots of `mark` whose circle, `slack` pixels larger, may hold `(px, py)`, in order; every dot for a series of
 * few. */
function dotsNear(
  mark: DotsMark,
  { px, py, slack }: { readonly px: number; readonly py: number; readonly slack: number },
): Iterable<number> {
  if (mark.x.length <= fewDots) {
    return mark.x.keys();
  }
  const { buckets, largest } = dotIndex(mark);
  const reach = largest + slack;
  const near: number[] = [];
  for (let column = bucket(px - reach); column <= bucket(px + reach); column += 1) {
    for (let row = bucket(py - reach); row <= bucket(py + reach); row += 1) {
      near.push(...(buckets.get(keyOf(column, row)) ?? []));
    }
  }
  return near.toSorted((one, other) => one - other);
}

export { dotsNear, dotsOf, marksNear };
