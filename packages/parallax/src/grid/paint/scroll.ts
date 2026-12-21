/* A scroll that moves pixels. Most of what a scroll shows was on the canvas already, a whole number of rows or a
 * distance across from where it is now, so the painter copies it there with `drawImage`, from the canvas onto itself,
 * and paints only the band of rows or the strip of columns it exposed. It needs whole device pixels (device-pixels.ts):
 * a row whose height is a whole number of them, and a distance across that is, copy to exactly what painting them
 * would draw. Anything else, and a distance as large as the area it moves, is painted whole. */

import { screenX, scrolledColumns } from "#grid/geometry.ts";
import type { ColumnGeometry } from "#grid/geometry.ts";

import type { Exposed } from "./damage.ts";

/** How near a whole number of device pixels a distance must be to be copied, for floating point's error. */
const slack = 1e-3;

/** Where a pass's view sits: its first row and its horizontal scroll, in CSS pixels. */
interface Place {
  readonly first: number;
  readonly scrollLeft: number;
}

/** The canvas a scroll moves on, in device pixels: its size; the body band between the header and the totals row,
 * which rows scroll in; and where the scrolling columns start, after the pinned ones. With its ratio and a row's
 * height in CSS pixels, and whether pinned columns show a line at their edge once anything is scrolled. */
interface Board {
  readonly width: number;
  readonly height: number;
  readonly bodyTop: number;
  readonly bodyBottom: number;
  readonly frozen: number;
  readonly ratio: number;
  readonly rowPx: number;
  readonly pinnedEdge: boolean;
  /** Where the scrolling columns' cells begin, in device pixels across, as the view now stands. */
  readonly edges: readonly number[];
}

/** A copy of the canvas onto itself, `width` by `height` device pixels from `from` to `to`, and what it exposes. */
interface Copy {
  readonly from: readonly [x: number, y: number];
  readonly to: readonly [x: number, y: number];
  readonly width: number;
  readonly height: number;
  readonly exposed: Exposed;
}

/** `value` as a whole number, or null if it is not one within the slack. */
function whole(value: number): number | null {
  const rounded = Math.round(value);
  return Math.abs(value - rounded) <= slack ? rounded : null;
}

/** The copy that moves the body's rows `rows` rows up, down for a negative count, or null if it cannot. */
function rowsCopy(rows: number, board: Board): Copy | null {
  const step = whole(board.rowPx * board.ratio);
  const band = board.bodyBottom - board.bodyTop;
  const distance = step === null ? band : Math.abs(rows) * step;
  if (distance >= band) {
    return null;
  }
  const kept = band - distance;
  const [top, bottom] = [board.bodyTop, board.bodyBottom];
  return rows > 0
    ? {
        exposed: { axis: "rows", end: bottom, start: bottom - distance },
        from: [0, top + distance],
        height: kept,
        to: [0, top],
        width: board.width,
      }
    : {
        exposed: { axis: "rows", end: top + distance, start: top },
        from: [0, top],
        height: kept,
        to: [0, top + distance],
        width: board.width,
      };
}

/** The copy that moves the scrolling columns `across` CSS pixels left, right for a negative distance, or null if it
 * cannot: the distance is not whole device pixels, or the pinned columns' edge appears or goes. */
function columnsCopy(across: number, board: Board, scrolled: boolean): Copy | null {
  const moved = whole(across * board.ratio);
  const strip = board.width - board.frozen;
  if (moved === null || Math.abs(moved) >= strip || (board.pinnedEdge && scrolled)) {
    return null;
  }
  const distance = Math.abs(moved);
  const kept = strip - distance;
  const [left, right] = [board.frozen, board.width];
  // The strip repainted reaches to the edge of the cell it starts or ends in: a clip that cut through a cell's text
  // would smooth its glyphs' edge otherwise than the copied half beside it, under subpixel antialiasing.
  const cellStart = Math.max(left, ...board.edges.filter((edge) => edge <= right - distance));
  const cellEnd = Math.min(right, ...board.edges.filter((edge) => edge >= left + distance));
  return moved > 0
    ? {
        exposed: { axis: "columns", end: right, start: cellStart },
        from: [left + distance, 0],
        height: board.height,
        to: [left, 0],
        width: kept,
      }
    : {
        exposed: { axis: "columns", end: cellEnd, start: left },
        from: [left, 0],
        height: board.height,
        to: [left + distance, 0],
        width: kept,
      };
}

/**
 * How a view at `now`, drawn last at `was`, is drawn: `"still"` if it has not moved, a copy if it moved by rows alone or
 * across alone and the copy keeps part of the canvas, or `"paint"` to paint it whole.
 */
function scrollCopy(was: Place, now: Place, board: Board): Copy | "still" | "paint" {
  const rows = now.first - was.first;
  const across = now.scrollLeft - was.scrollLeft;
  if (rows === 0 && across === 0) {
    return "still";
  }
  if (rows !== 0 && across !== 0) {
    return "paint";
  }
  // The pinned columns' edge shows once anything is scrolled, so a scroll to or from the left edge paints it.
  const edge = was.scrollLeft > 0 !== now.scrollLeft > 0;
  const copy = rows === 0 ? columnsCopy(across, board, edge) : rowsCopy(rows, board);
  return copy ?? "paint";
}

/** Sets `context` to draw in device pixels, opaque and unsmoothed, so that an image drawn at whole pixels is copied. */
function untransformed(context: CanvasRenderingContext2D): void {
  context.setTransform(1, 0, 0, 1, 0, 0);
  Object.assign(context, { globalAlpha: 1, imageSmoothingEnabled: false });
}

/** The size a scratch canvas of `size` takes to copy `copy` for a canvas of `main`: as large as either copy needs, kept
 * from one copy to the next, but no more than the canvas itself once it is less than half the size, as after a grid is
 * maximized and restored, so that its memory comes back. */
function scratchSize(
  size: { readonly width: number; readonly height: number },
  { copy, main }: { readonly copy: Copy; readonly main: { width: number; height: number } },
): { readonly width: number; readonly height: number } {
  const oversized = size.width > 2 * main.width || size.height > 2 * main.height;
  const [width, height] = oversized ? [main.width, main.height] : [size.width, size.height];
  return { height: Math.max(height, copy.height), width: Math.max(width, copy.width) };
}

/** A 2D context of `canvas`, sized as `scratchSize` says, ready to copy whole pixels. */
function copyingContext(
  canvas: HTMLCanvasElement,
  sizes: { readonly copy: Copy; readonly main: HTMLCanvasElement },
): CanvasRenderingContext2D | null {
  const { width, height } = scratchSize(canvas, sizes);
  if (canvas.width !== width || canvas.height !== height) {
    Object.assign(canvas, { height, width });
  }
  const context = canvas.getContext("2d", { alpha: false });
  if (context !== null) {
    untransformed(context);
  }
  return context;
}

/**
 * Copies the canvas onto itself as `copy` says, in device pixels, whatever the context's transform, through `scratch`,
 * a canvas of the painter's own. Drawing a canvas onto itself makes Chromium take a snapshot of the whole canvas and
 * copy it again before the next drawing changes it; through a scratch canvas only the pixels that stay are copied, out
 * and back, which costs half as much. Returns false, having copied nothing, where the scratch canvas has no context.
 */
function blit(
  context: CanvasRenderingContext2D,
  { copy, scratch }: { copy: Copy; scratch: HTMLCanvasElement },
): boolean {
  const { from, to, width, height } = copy;
  const kept = copyingContext(scratch, { copy, main: context.canvas });
  if (kept === null) {
    return false;
  }
  kept.drawImage(context.canvas, from[0], from[1], width, height, 0, 0, width, height);
  context.save();
  untransformed(context);
  context.drawImage(scratch, 0, 0, width, height, to[0], to[1], width, height);
  context.restore();
  return true;
}

/** Where the scrolling columns' cells begin across the canvas, in device pixels, scrolled `scrollLeft` CSS pixels. */
function columnEdges(
  geometry: ColumnGeometry,
  {
    scrollLeft,
    width,
    ratio,
  }: { readonly scrollLeft: number; readonly width: number; readonly ratio: number },
): readonly number[] {
  return scrolledColumns(geometry, scrollLeft, width).map((column) =>
    Math.round(screenX(geometry, column, scrollLeft) * ratio),
  );
}

export { blit, columnEdges, scratchSize, scrollCopy };
export type { Board, Copy, Place };
