/* The Clear button at the foot of a picker's popover, which empties a field that may be emptied, as MonthPicker and
 * TreeSelect offer it with `clearable`, and DateRangePicker under its typed range. */

import type { ReactElement } from "react";

import { Button } from "./button.tsx";

/** Clear, under a line, disabled while the field is empty; nothing when the field may not be emptied. */
function PickerClear({
  onClear,
  empty,
}: {
  /** Empties the field, or `undefined` when it may not be emptied. */
  readonly onClear: (() => void) | undefined;
  /** Whether the field is empty already. */
  readonly empty: boolean;
}): ReactElement | null {
  return onClear === undefined ? null : (
    <div className="flex justify-end border-t border-edge pt-2">
      <Button variant="ghost" size="sm" disabled={empty} onClick={onClear}>
        Clear
      </Button>
    </div>
  );
}

export { PickerClear };
