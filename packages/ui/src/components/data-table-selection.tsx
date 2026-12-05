/* DataTable's selection in its toolbar: how many rows are selected, and the app's actions on every one of them at
 * once, from `selectionActions`, as buttons while any row is selected. An action may empty the selection, as cancelling
 * the rows does, and take its own button away; the focus then moves to the count, which says none is selected,
 * rather than to the page. A ref's cleanup sees the focus inside the buttons before they leave the page, and the
 * count takes it once they have. */

import { useLayoutEffect, useRef } from "react";
import type { ReactElement } from "react";

import { Button } from "./button.tsx";
import type { DataTableRowAction } from "./data-table-columns.ts";

const counts = new Intl.NumberFormat("en-US");

/** The app's actions on the selected rows, each a button. */
function SelectionActions({
  actions,
  onFocusLost,
}: {
  readonly actions: readonly DataTableRowAction[];
  readonly onFocusLost: () => void;
}): ReactElement {
  return (
    <div
      data-slot="data-table-selection-actions"
      className="flex flex-wrap items-center gap-2"
      ref={(node) => () => {
        if (node?.contains(document.activeElement) === true) {
          onFocusLost();
        }
      }}
    >
      {actions.map(({ label, onSelect, variant, disabled }) => (
        <Button
          key={label}
          variant={variant === "destructive" ? "destructive" : "outline"}
          size="sm"
          disabled={disabled}
          onClick={onSelect}
        >
          {label}
        </Button>
      ))}
    </div>
  );
}

/** The selection's count and the app's actions on it, which show while any row is selected. */
function SelectionCount({
  selected,
  rows,
  actions,
}: {
  readonly selected: number;
  readonly rows: number;
  readonly actions: readonly DataTableRowAction[];
}): ReactElement {
  const count = useRef<HTMLOutputElement>(null);
  const lost = useRef(false);
  useLayoutEffect(() => {
    if (!lost.current) {
      return;
    }
    lost.current = false;
    if (document.activeElement === null || document.activeElement === document.body) {
      count.current?.focus();
    }
  });
  return (
    <>
      <output
        ref={count}
        tabIndex={-1}
        className="text-sm text-muted-foreground tabular-nums"
        aria-live="polite"
      >
        {`${counts.format(selected)} of ${counts.format(rows)} selected`}
      </output>
      {selected === 0 || actions.length === 0 ? null : (
        <SelectionActions
          actions={actions}
          onFocusLost={() => {
            lost.current = true;
          }}
        />
      )}
    </>
  );
}

export { SelectionCount };
