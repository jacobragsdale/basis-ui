/* What screen readers hear of a grid, which they cannot read from its canvas: the focused cell, with its column's
 * title and whether its row is chosen, the size of a selection of more than one cell, and how many rows are chosen. */

import type { CellFlag } from "#frame/cell.ts";
import type { GridModel } from "./model.ts";
import { groupText } from "./paint/scene.ts";
import { rangeOf } from "./selection.ts";
import type { CellRef, Selection } from "./selection.ts";

/** The focused cell as a screen reader reads it: its place in the view, counted from 1, and what it says. */
interface ActiveCell {
  readonly id: string;
  readonly rowIndex: number;
  readonly columnIndex: number;
  readonly text: string;
  readonly selected: boolean;
  /** How its column orders and filters the rows, such as `Sorted descending. Filtered.`; empty when it does neither. */
  readonly description: string;
  /** Group expansion state for screen readers on grouped rows. */
  readonly expanded: boolean | undefined;
  /** 1-based group nesting depth for screen readers on grouped rows. */
  readonly level: number | undefined;
}

/** How the view orders and filters by data column `column`: what a column header's `aria-sort` and filter mark say,
 * which a canvas grid has no header for. */
function columnState(model: GridModel, column: number): string {
  const name = model.frame?.columns[column - model.frame.firstColumn]?.name;
  const { layout } = model;
  if (name === undefined || layout === null) {
    return "";
  }
  const sort = layout.sort.find((entry) => entry.column === name);
  const sorted =
    sort === undefined ? "" : `Sorted ${sort.descending ? "descending" : "ascending"}.`;
  const filtered = layout.filters.some((filter) => filter.column === name) ? "Filtered." : "";
  return [sorted, filtered].filter((part) => part !== "").join(" ");
}

/** What a cell says while its rows load. */
const loadingSpeech = "Loading…";

const flagNotes: Readonly<Partial<Record<CellFlag, string>>> = {
  mixed: "Mixed currencies or units.",
  overflow: "Value overflowed.",
  undefined: "Value undefined.",
};

function formatDataCell(
  data: NonNullable<GridModel["frame"]>["columns"][number],
  local: number,
): string {
  const flagNote = flagNotes[data.flag(local)];
  const base = `${data.title}: ${data.text(local)}`;
  return flagNote === undefined ? base : `${base}. ${flagNote}`;
}

/** What the focused cell says: its column's title and its text (plus any flag note), or that its rows are still
 * loading. */
function cellSpeech(model: GridModel, focus: CellRef): string {
  const { frame } = model;
  const local = frame === null ? -1 : focus.row - frame.firstRow;
  if (frame === null || local < 0 || local >= frame.rowCount) {
    return loadingSpeech;
  }
  if (focus.column === -1) {
    return frame.tree === null ? "" : groupText(frame.tree, local);
  }
  const data = frame.columns[focus.column - frame.firstColumn];
  return data === undefined ? loadingSpeech : formatDataCell(data, local);
}

function treeMeta(
  model: GridModel,
  row: number,
): { readonly expanded: boolean | undefined; readonly level: number | undefined } {
  const { frame } = model;
  const local = frame === null ? -1 : row - frame.firstRow;
  if (frame?.tree === null || frame === null || local < 0 || local >= frame.rowCount) {
    return { expanded: undefined, level: undefined };
  }
  const expanded = frame.tree.expanded(local);
  return {
    expanded: expanded ?? undefined,
    level: frame.tree.depth(local) + 1,
  };
}

/** The focused cell as a screen reader reads it, as the grid's active descendant. Each cell has its own id, so a
 * screen reader announces every move. */
function describeCell(
  model: GridModel,
  { focus, id }: { readonly focus: CellRef; readonly id: string },
): ActiveCell {
  const { geometry } = model;
  // The checkboxes and the group column come before the data columns, each one column for a screen reader.
  const before = (geometry.selectPx > 0 ? 1 : 0) + (geometry.treePx > 0 ? 1 : 0);
  const { selection } = model.interaction;
  const chosen = model.choice.chosen(model.frame, focus.row) ? "Row selected. " : "";
  const speech = cellSpeech(model, focus);
  // A cell read while its rows load has an id of its own, so that it is read again once they come.
  const loading = speech === loadingSpeech ? "-loading" : "";
  const tree = treeMeta(model, focus.row);
  return {
    columnIndex: focus.column + before + 1,
    description: columnState(model, focus.column),
    expanded: tree.expanded,
    id: `${id}-cell-${String(focus.row)}-${String(focus.column)}${loading}`,
    level: tree.level,
    rowIndex: focus.row + 1,
    selected: selection !== null,
    text: chosen + speech,
  };
}

/** The size of a selection of more than one cell, such as `3 rows by 2 columns selected`; empty otherwise. */
function describeRange(selection: Selection | null): string {
  if (selection === null) {
    return "";
  }
  const range = rangeOf(selection);
  const rows = range.bottom - range.top + 1;
  const columns = range.right - range.left + 1;
  if (rows === 1 && columns === 1) {
    return "";
  }
  const rowText = `${rows.toLocaleString("en-US")} ${rows === 1 ? "row" : "rows"}`;
  return `${rowText} by ${String(columns)} ${columns === 1 ? "column" : "columns"} selected`;
}

/** How many rows are chosen, such as `3 rows selected`; empty for none, or when rows are not chosen. */
function describeRows(count: number | null): string {
  if (count === null || count === 0) {
    return "";
  }
  return `${count.toLocaleString("en-US")} ${count === 1 ? "row" : "rows"} selected`;
}

export { describeCell, describeRange, describeRows };
export type { ActiveCell };
