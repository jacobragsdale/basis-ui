/* What a draw of the grid's canvas must draw again: everything, when what a full redraw depends on changed; the cells
 * the selection moved over, and the rows the pointer moved over; and, after a scroll that moved the pixels, nothing it
 * remembers of the cells that left the view. */

import type { FrameData } from "#frame/frame.ts";
import type { CellRange, CellRef } from "#grid/selection.ts";

import type { Area, Scene } from "./scene.ts";

/** What the header alone shows of the pointer: the header under it, the column whose menu is open, and a header being
 * dragged. A change to it draws the header again, and leaves the rows. */
function headerShapeOf(scene: Scene): string {
  return JSON.stringify([scene.hoverHeader, scene.menuColumn, scene.drag]);
}

/** Everything a full redraw depends on, as one comparable string. Where the view is scrolled to is not: a scroll moves
 * the pixels it can and paints what it exposed, nor is the pointer over the header, which draws the header alone. */
function shapeOf(scene: Scene, at: Area, ratio: number): string {
  const { frame, layout, geometry } = scene;
  const versions =
    frame === null
      ? null
      : [
          frame.configVersion.toString(),
          frame.loadVersion.toString(),
          frame.totalRows,
          frame.totals === null,
        ];
  const decor =
    layout === null
      ? null
      : [
          layout.column_widths,
          layout.sort,
          layout.group_sort,
          layout.filters,
          layout.pinned,
          layout.cells ?? null,
          layout.rules ?? null,
          // The header's checkbox is drawn with the header, so a change to it draws everything again.
          scene.rowSelection?.header ?? null,
        ];
  const columns = [geometry.selectPx, geometry.treePx, geometry.contentWidth];
  return JSON.stringify([[at.width, at.height, ratio], versions, columns, decor]);
}

/** What a cell's text depends on besides its row and column: the frame, and the search its matches are marked for. */
type DrawnWith = readonly [FrameData | null, string];

function drawnWith(scene: Scene): DrawnWith {
  const { search, searched, labelsSearched } = scene.searched;
  return [scene.frame, JSON.stringify([search, [...searched], labelsSearched])];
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

/** Whether the selection moved since the canvas was drawn. */
function moved(now: Shown, was: Shown): boolean {
  return JSON.stringify([now.range, now.focus]) !== JSON.stringify([was.range, was.focus]);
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
 * the row the pointer left and the row it entered, whose highlight spans the row, and, whenever the selection moves,
 * the focus's row before and after. The focused cell's ring is not snapped to device pixels, so at a ratio such as 1.25
 * its left edge reaches a fraction of a device pixel into the cell before it, which only drawing the row in order
 * keeps as a full redraw paints it.
 */
function rowsToRedraw(
  now: Shown,
  was: Shown,
  rows: { readonly first: number; readonly count: number },
): RowsToRedraw {
  const selection = moved(now, was);
  const touched = selection ? selectionRows(now, was, rows) : [];
  const focused = selection ? focusRows(now, was) : [];
  return { stale: new Set([...focused, ...hoverRows(now, was)]), touched: new Set(touched) };
}

/** The rows and data columns in view, as a scroll leaves them: the view rows from `first`, `count` of them, and the
 * columns, -2 for the checkboxes and -1 for the group column. */
interface InView {
  readonly first: number;
  readonly count: number;
  readonly columns: ReadonlySet<number>;
}

/** Whether the cell of key `key`, `row:column`, is in view. */
function keyInView(key: string, view: InView): boolean {
  const colon = key.indexOf(":");
  const [row, column] = [Number(key.slice(0, colon)), Number(key.slice(colon + 1))];
  return row >= view.first && row < view.first + view.count && view.columns.has(column);
}

/** What the painter remembers of what it drew: each cell's text, by cell key, its tooltip, the rows drawn, each
 * header's title, and the totals the totals row showed. A full redraw forgets it all; a scroll that moves the pixels
 * forgets what it took out of view, so that what is remembered stays the size of the view however far it scrolls, and a
 * cell that comes back is painted with what the scroll exposes. */
class Memory {
  public readonly drawn = new Map<string, string>();
  public readonly notes = new Map<string, string>();
  public readonly drawnRows = new Set<number>();
  public readonly chosenRows = new Map<number, boolean>();
  public readonly titles = new Map<number, string>();
  /** The totals the totals row was drawn with, or undefined until it is drawn. */
  public totals: FrameData["totals"] | undefined = undefined;
  /** What the header was drawn showing of the pointer, as `headerShapeOf` gives it. */
  public header = "";
  /** The frame and the search the canvas was last drawn with. */
  #drawnWith: DrawnWith = [null, ""];

  /** Remembers the frame and search `scene` draws with; returns whether they are those of the draw before, so that no
   * cell's text changed. */
  public drawingWith(scene: Scene): boolean {
    const now = drawnWith(scene);
    const [frame, search] = this.#drawnWith;
    this.#drawnWith = now;
    return now[0] !== null && now[0] === frame && now[1] === search;
  }

  /** Forgets everything, for a full redraw. */
  public clear(): void {
    this.drawn.clear();
    this.notes.clear();
    this.drawnRows.clear();
    this.chosenRows.clear();
    this.titles.clear();
    this.totals = undefined;
    this.header = "";
  }

  /** Forgets the cells, rows and headers out of `view`. */
  public keepOnly(view: InView): void {
    const inRows = (row: number): boolean => row >= view.first && row < view.first + view.count;
    forget(this.drawn, (key) => keyInView(key, view));
    forget(this.notes, (key) => keyInView(key, view));
    forget(this.drawnRows, inRows);
    forget(this.chosenRows, inRows);
    forget(this.titles, (column) => view.columns.has(column));
  }
}

export { Memory, headerShapeOf, nothingShown, rowsToRedraw, shapeOf };
export type { InView, RowsToRedraw, Shown };
