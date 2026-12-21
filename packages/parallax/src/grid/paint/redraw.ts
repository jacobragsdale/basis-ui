/* What a draw of the grid's canvas must draw again: everything, when what a full redraw depends on changed; the cells
 * the selection moved over, and the rows the pointer moved over; and, after a scroll that moved the pixels, nothing it
 * remembers of the cells that left the view. */

import type { FrameData } from "#frame/frame.ts";
import type { CellRange, CellRef } from "#grid/selection.ts";
import type { Layout } from "#layout/layout.ts";
import { widthsOf } from "#layout/widths.ts";

import { CellMap } from "./cell-map.ts";
import type { InView } from "./cell-map.ts";
import type { Area, Scene } from "./scene.ts";

/** Values to compare part by part with `sameParts`, each a number, a string, a boolean or an object compared by
 * identity: comparing them costs nothing, where writing them as JSON on every draw did. */
type Parts = readonly unknown[];

/** Whether `one` and `other` hold the same parts. */
function sameParts(one: Parts | null, other: Parts): boolean {
  return (
    one !== null && one.length === other.length && one.every((part, index) => part === other[index])
  );
}

/** What the header alone shows of the pointer: the header under it, the column whose menu is open, and a header being
 * dragged. A change to it draws the header again, and leaves the rows. */
function headerShapeOf(scene: Scene): Parts {
  const { drag } = scene;
  return [scene.hoverHeader, scene.menuColumn, drag?.from ?? null, drag?.before ?? null];
}

/** The parts of each layout drawn that a full redraw depends on, as one string, written once for each layout: a
 * layout taken again whole, with the same values, draws as it did. */
const decorations = new WeakMap<Layout, string>();

function decorOf(layout: Layout | null): string | null {
  if (layout === null) {
    return null;
  }
  const known = decorations.get(layout);
  if (known !== undefined) {
    return known;
  }
  const decor = JSON.stringify([
    widthsOf(layout),
    layout.sort,
    layout.group_sort,
    layout.filters,
    layout.pinned,
    layout.cells ?? null,
    layout.rules ?? null,
  ]);
  decorations.set(layout, decor);
  return decor;
}

/** Everything a full redraw depends on, part by part. A reload is not: a table keeps its columns through one, and each
 * cell's drawn key says whether what it shows changed. Where the view is scrolled to is not: a scroll moves the pixels
 * it can and paints what it exposed, nor is the pointer over the header, which draws the header alone. */
function shapeOf(
  scene: Pick<Scene, "frame" | "layout" | "rowSelection"> & {
    readonly geometry: Pick<Scene["geometry"], "contentWidth" | "selectPx" | "treePx">;
  },
  at: Pick<Area, "height" | "width">,
  ratio: number,
): Parts {
  const { frame, geometry } = scene;
  return [
    at.width,
    at.height,
    ratio,
    frame?.configVersion ?? null,
    frame?.totalRows ?? null,
    frame === null ? null : frame.totals === null,
    decorOf(scene.layout),
    // The header's checkbox is drawn with the header, so a change to it draws everything again.
    scene.rowSelection?.header ?? null,
    geometry.selectPx,
    geometry.treePx,
    geometry.contentWidth,
  ];
}

/** What a cell's text depends on besides its row and column: the frame, and the search its matches are marked for. */
interface DrawnWith {
  readonly frame: FrameData | null;
  readonly search: string;
  readonly searched: ReadonlySet<string>;
  readonly labelsSearched: boolean;
}

function drawnWith(scene: Scene): DrawnWith {
  return { frame: scene.frame, ...scene.searched };
}

/** Whether two sets hold the same values. */
function sameSet(one: ReadonlySet<string>, other: ReadonlySet<string>): boolean {
  return one.size === other.size && [...one].every((value) => other.has(value));
}

/** Whether a draw with `now` draws each cell's text as one with `was` did. */
function sameText(now: DrawnWith, was: DrawnWith): boolean {
  return (
    now.frame !== null &&
    now.frame === was.frame &&
    now.search === was.search &&
    now.labelsSearched === was.labelsSearched &&
    sameSet(now.searched, was.searched)
  );
}

/** Forgets the entries of `keyed` whose key `keep` refuses. */
function forget<TKey>(keyed: Set<TKey> | Map<TKey, unknown>, keep: (key: TKey) => boolean): void {
  for (const key of keyed.keys()) {
    if (!keep(key)) {
      keyed.delete(key);
    }
  }
}

/** Whether a row is in a range. */
function covered(range: CellRange | null, row: number): boolean {
  return range !== null && row >= range.top && row <= range.bottom;
}

/** What the canvas showed when it was last drawn: its selection, focus and highlighted row. */
interface Shown {
  readonly range: CellRange | null;
  readonly focus: CellRef | null;
  readonly hover: number | null;
}

const nothingShown: Shown = { focus: null, hover: null, range: null };

/** Whether two ranges span the same columns, so that a row both cover keeps each cell's selection. */
function sameColumns(one: CellRange | null, other: CellRange | null): boolean {
  return one === null || other === null || (one.left === other.left && one.right === other.right);
}

/** The rows whose focus moved: the focus's row before and after. */
function focusRows(now: Shown, was: Shown): number[] {
  return [now.focus?.row, was.focus?.row].filter((row) => row !== undefined);
}

/** The visible rows whose cells the selection may have moved over: those one range covers and the other does not, or,
 * when the ranges span other columns, those either covers; and the focus's rows. A draw walks them, and each cell's
 * drawn key, which holds whether it is selected and focused, says whether it is drawn again. */
function selectionRows(
  now: Shown,
  was: Shown,
  rows: { readonly first: number; readonly count: number },
): number[] {
  const touched: number[] = [];
  const columns = sameColumns(now.range, was.range);
  const focused = new Set(focusRows(now, was));
  for (let row = rows.first; row < rows.first + rows.count; row += 1) {
    const [isIn, wasIn] = [covered(now.range, row), covered(was.range, row)];
    if (focused.has(row) || (columns ? isIn !== wasIn : isIn || wasIn)) {
      touched.push(row);
    }
  }
  return touched;
}

/** The rows the pointer left and entered. */
function hoverRows(now: Shown, was: Shown): number[] {
  if (now.hover === was.hover) {
    return [];
  }
  return [now.hover, was.hover].filter((row) => row !== null);
}

/** Whether two ranges are the same cells. */
function sameRange(one: CellRange | null, other: CellRange | null): boolean {
  return one === null || other === null
    ? one === other
    : one.top === other.top &&
        one.left === other.left &&
        one.bottom === other.bottom &&
        one.right === other.right;
}

/** Whether the selection moved since the canvas was drawn. */
function moved(now: Shown, was: Shown): boolean {
  const [focus, wasFocus] = [now.focus, was.focus];
  const sameFocus =
    focus === null || wasFocus === null
      ? focus === wasFocus
      : focus.row === wasFocus.row && focus.column === wasFocus.column;
  return !sameFocus || !sameRange(now.range, was.range);
}

/** The rows a draw looks at again although their text is unchanged. */
interface RowsToRedraw {
  /** Rows drawn again whole. */
  readonly stale: ReadonlySet<number>;
  /** Rows walked, whose cells are drawn again only where their drawn keys changed. */
  readonly touched: ReadonlySet<number>;
}

/**
 * The rows to look at again although their text is unchanged, of the visible `rows`. Those the selection moved over
 * are touched: each of their cells is drawn again only if its selection or focus changed, which its drawn key holds,
 * so extending a selection by a row draws that row's cells and not the range's. The rows drawn again whole are stale:
 * the row the pointer left and the row it entered, whose highlight spans the row, and the focus's row before and after,
 * whenever the selection moves or the frame is another. The focused cell's ring is not snapped to device pixels, so at a
 * ratio such as 1.25 its left edge reaches a fraction of a device pixel into the cell before it, which only drawing the
 * row in order keeps as a full redraw paints it.
 */
function rowsToRedraw(
  now: Shown,
  was: Shown,
  rows: { readonly first: number; readonly count: number; readonly sameFrame: boolean },
): RowsToRedraw {
  const selection = moved(now, was);
  const touched = selection ? selectionRows(now, was, rows) : [];
  const focused = selection || !rows.sameFrame ? focusRows(now, was) : [];
  return { stale: new Set([...focused, ...hoverRows(now, was)]), touched: new Set(touched) };
}

/** What the painter remembers of what it drew: each cell's text, by cell, its tooltip, the rows drawn, each header's
 * title, and the totals the totals row showed. A full redraw forgets it all; a scroll that moves the pixels forgets
 * what it took out of view, so that what is remembered stays the size of the view however far it scrolls, and a cell
 * that comes back is painted with what the scroll exposes. */
class Memory {
  public readonly drawn = new CellMap<string>();
  public readonly notes = new CellMap<string>();
  public readonly drawnRows = new Set<number>();
  public readonly chosenRows = new Map<number, boolean>();
  public readonly titles = new Map<number, string>();
  /** The totals the totals row was drawn with, or undefined until it is drawn. */
  public totals: FrameData["totals"] | undefined = undefined;
  /** What the header was drawn showing of the pointer, as `headerShapeOf` gives it, or null until it is drawn. */
  public header: Parts | null = null;
  /** The frame and the search the canvas was last drawn with. */
  #drawnWith: DrawnWith | null = null;

  /** Remembers the frame and search `scene` draws with; returns whether they are those of the draw before, so that no
   * cell's text changed. */
  public drawingWith(scene: Scene): boolean {
    const now = drawnWith(scene);
    const was = this.#drawnWith;
    this.#drawnWith = now;
    return was !== null && sameText(now, was);
  }

  /** Forgets everything, for a full redraw. */
  public clear(): void {
    this.drawn.clear();
    this.notes.clear();
    this.drawnRows.clear();
    this.chosenRows.clear();
    this.titles.clear();
    this.totals = undefined;
    this.header = null;
  }

  /** Forgets the cells, rows and headers out of `view`. */
  public keepOnly(view: InView): void {
    const inRows = (row: number): boolean => row >= view.first && row < view.first + view.count;
    this.drawn.keepOnly(view);
    this.notes.keepOnly(view);
    forget(this.drawnRows, inRows);
    forget(this.chosenRows, inRows);
    forget(this.titles, (column) => view.columns.has(column));
  }
}

export { Memory, headerShapeOf, nothingShown, rowsToRedraw, sameParts, shapeOf };
export type { Parts, RowsToRedraw, Shown };
