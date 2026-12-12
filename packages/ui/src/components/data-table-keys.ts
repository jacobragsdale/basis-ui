/* Keyboard navigation for interactive DataTable rows: roving-tabindex ArrowUp/ArrowDown/Home/End across rows,
 * Space to toggle selection, Enter to activate or follow rowHref, and Ctrl+F to focus the toolbar filter. */

import type { KeyboardEvent } from "react";

interface RowKeyOptions<TRow> {
  readonly row: TRow;
  readonly id: string;
  readonly selected: boolean;
  readonly selectable: boolean;
  readonly onToggle: (id: string, checked: boolean, shift: boolean) => void;
  readonly onActivate: ((row: TRow) => void) | undefined;
}

function rowIndexTarget(key: string, current: number, count: number): number | undefined {
  switch (key) {
    case "ArrowDown": {
      return Math.min(current + 1, count - 1);
    }
    case "ArrowUp": {
      return Math.max(current - 1, 0);
    }
    case "Home": {
      return 0;
    }
    case "End": {
      return count - 1;
    }
    default: {
      return undefined;
    }
  }
}

function targetRowOf(
  currentRow: HTMLTableRowElement,
  key: string,
): HTMLTableRowElement | undefined {
  const body = currentRow.closest("tbody");
  if (body === null) {
    return undefined;
  }
  const rows = [...body.querySelectorAll<HTMLTableRowElement>('[data-slot="table-row"][tabindex]')];
  const index = rows.indexOf(currentRow);
  const next = index === -1 ? undefined : rowIndexTarget(key, index, rows.length);
  return next === undefined ? undefined : rows[next];
}

/** Moves roving tabindex focus to another row inside the same `tbody`. */
function moveRowFocus(event: KeyboardEvent<HTMLTableRowElement>): boolean {
  const target = targetRowOf(event.currentTarget, event.key);
  if (target === undefined || target === event.currentTarget) {
    return false;
  }
  event.preventDefault();
  event.currentTarget.tabIndex = -1;
  target.tabIndex = 0;
  target.focus();
  return true;
}

/** Focuses the DataTable's toolbar search box on Ctrl+F / Cmd+F. */
function focusTableFilter(event: KeyboardEvent<HTMLTableRowElement>): boolean {
  if (!(event.ctrlKey || event.metaKey) || event.altKey || event.key.toLowerCase() !== "f") {
    return false;
  }
  const table = event.currentTarget.closest('[data-slot="data-table"]');
  const input = table?.querySelector<HTMLInputElement>(
    '[data-slot="data-table-toolbar"] input[type="search"]',
  );
  if (input === null || input === undefined) {
    return false;
  }
  event.preventDefault();
  input.focus();
  return true;
}

function activateRow<TRow>(
  event: KeyboardEvent<HTMLTableRowElement>,
  row: TRow,
  onActivate: ((row: TRow) => void) | undefined,
): void {
  event.preventDefault();
  if (onActivate === undefined) {
    event.currentTarget
      .querySelector<HTMLAnchorElement>('a[data-slot="data-table-row-link"]')
      ?.click();
  } else {
    onActivate(row);
  }
}

/** Handles keyboard navigation, selection, activation, and Ctrl+F on a DataTable row. */
function handleRowKeyDown<TRow>(
  event: KeyboardEvent<HTMLTableRowElement>,
  { row, id, selected, selectable, onToggle, onActivate }: RowKeyOptions<TRow>,
): void {
  if (focusTableFilter(event) || event.target !== event.currentTarget || moveRowFocus(event)) {
    return;
  }
  if (event.key === " " && selectable) {
    event.preventDefault();
    onToggle(id, !selected, event.shiftKey);
  } else if (event.key === "Enter") {
    activateRow(event, row, onActivate);
  }
}

function rowTabIndex(interactive: boolean, index: number): number | undefined {
  if (!interactive) {
    return undefined;
  }
  return index === 0 ? 0 : -1;
}

export { handleRowKeyDown, rowTabIndex };
