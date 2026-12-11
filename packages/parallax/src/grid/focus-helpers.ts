/* Helpers for keeping keyboard focus pinned to a row key across reload diffs and showing a cell's tooltip when
 * keyboard focus lands on a truncated or flagged cell. */

import { screenX } from "./geometry.ts";
import type { GridHost } from "./host.ts";
import type { GridModel } from "./model.ts";
import { cellKey } from "./paint/scene.ts";
import type { CellRef, Selection } from "./selection.ts";

/** Tooltip offset from the bottom-left of a keyboard-focused cell. */
const focusTooltipGap = 4;

/** Finds the view row index matching `key` in the current loaded frame, or `null` when not loaded. */
function rowForKey(model: GridModel, key: string): number | null {
  const { frame } = model;
  if (frame === null) {
    return null;
  }
  for (let local = 0; local < frame.rowCount; local += 1) {
    const viewRow = frame.firstRow + local;
    if (model.choice.keyAt(frame, viewRow) === key) {
      return viewRow;
    }
  }
  return null;
}

/** Keeps `selection` pinned to the row carrying `focusKey` after a reload changes row order. */
function pinSelectionToKey(
  model: GridModel,
  selection: Selection | null,
  focusKey: string | null,
): Selection | null {
  if (selection === null || focusKey === null) {
    return selection;
  }
  const nextRow = rowForKey(model, focusKey);
  if (nextRow === null || nextRow === selection.focus.row) {
    return selection;
  }
  const single =
    selection.anchor.row === selection.focus.row &&
    selection.anchor.column === selection.focus.column;
  const focus: CellRef = { column: selection.focus.column, row: nextRow };
  return { anchor: single ? focus : selection.anchor, focus };
}

function focusTooltipPosition(
  model: GridModel,
  focus: CellRef,
): { readonly x: number; readonly y: number } | null {
  const { metrics } = model;
  if (metrics === null || focus.column < 0) {
    return null;
  }
  const first = model.rows(metrics).firstRow(model.area.scrollTop, model.area.height);
  const x = screenX(model.geometry, focus.column, model.area.scrollLeft);
  const y = metrics.headerPx + (focus.row - first + 1) * metrics.rowPx + focusTooltipGap;
  return { x: Math.max(focusTooltipGap, x), y: Math.max(metrics.headerPx, y) };
}

/** Shows the note tooltip for `focus` when the grid holds keyboard focus and the cell has a note, else clears it. */
function syncFocusTooltip(host: GridHost, focus: CellRef | null): void {
  if (focus === null || document.activeElement !== host.dom.parts.scroll) {
    return;
  }
  const text = host.note(cellKey(focus.row, focus.column));
  const at = text === undefined ? null : focusTooltipPosition(host.model, focus);
  host.dom.tooltip(text !== undefined && at !== null ? { ...at, text } : null);
}

export { pinSelectionToKey, syncFocusTooltip };
