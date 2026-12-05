/* MonthPicker's popover: the year, between the buttons to the year before and after it, its twelve months as buttons,
 * the chosen one pressed and those outside the field's bounds disabled, and Clear where the field may be emptied. The
 * arrow keys move between the months, a row being a quarter, and stop at a bound, so the month focused, the one Tab
 * reaches, is always one the field takes. */

import { useId } from "react";
import { flushSync } from "react-dom";
import type { KeyboardEvent, ReactElement } from "react";

import { ChevronLeftIcon } from "#vendor/lucide/chevron-left.tsx";
import { ChevronRightIcon } from "#vendor/lucide/chevron-right.tsx";

import { Button } from "./button.tsx";
import { PickerClear } from "./picker-clear.tsx";
import { PopoverContent } from "./popover.tsx";
import { clamped, months, moved, shortName, within, yearWithin } from "./month-picker-months.ts";

/** The earliest and latest months a field takes, each none unless set. */
interface MonthBounds {
  readonly min?: Temporal.PlainYearMonth | undefined;
  readonly max?: Temporal.PlainYearMonth | undefined;
}

interface MonthGridProps {
  readonly current: Temporal.PlainYearMonth | null;
  readonly focused: Temporal.PlainYearMonth;
  readonly onFocusedChange: (month: Temporal.PlainYearMonth) => void;
  readonly onChoose: (month: Temporal.PlainYearMonth) => void;
  readonly bounds: MonthBounds;
  readonly gridId: string;
  /** Empties the field, when it may be emptied. */
  readonly onClear: (() => void) | undefined;
}

/** The year shown, between the buttons to the year before and after it, which stay focusable once disabled at a
 * bound, so the focus that pressed one stays on it rather than dropping out of the popover. */
function YearHeader({
  focused,
  onFocusedChange,
  bounds,
}: Pick<MonthGridProps, "focused" | "onFocusedChange" | "bounds">): ReactElement {
  return (
    <div className="flex items-center justify-between">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Previous year"
        disabled={!yearWithin(focused.year - 1, bounds)}
        focusableWhenDisabled
        onClick={() => {
          onFocusedChange(clamped(focused.subtract({ years: 1 }), bounds));
        }}
      >
        <ChevronLeftIcon />
      </Button>
      <span className="text-sm font-medium" aria-live="polite">
        {String(focused.year)}
      </span>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Next year"
        disabled={!yearWithin(focused.year + 1, bounds)}
        focusableWhenDisabled
        onClick={() => {
          onFocusedChange(clamped(focused.add({ years: 1 }), bounds));
        }}
      >
        <ChevronRightIcon />
      </Button>
    </div>
  );
}

/** One month's button, named by its short name and its year, as "Oct 2026", the year unseen: pressed when chosen,
 * disabled outside the bounds, and the only one Tab reaches when focused. */
function MonthButton({
  month,
  grid,
}: {
  readonly month: Temporal.PlainYearMonth;
  readonly grid: MonthGridProps;
}): ReactElement {
  const chosen = grid.current?.equals(month) ?? false;
  return (
    <Button
      variant={chosen ? "default" : "ghost"}
      size="sm"
      aria-pressed={chosen}
      disabled={!within(month, grid.bounds)}
      tabIndex={month.equals(grid.focused) ? 0 : -1}
      onClick={() => {
        grid.onChoose(month);
      }}
      onKeyDown={(event: KeyboardEvent<HTMLButtonElement>) => {
        const step = moved(month, event.key);
        const next = step === undefined ? undefined : clamped(step, grid.bounds);
        if (next !== undefined) {
          event.preventDefault();
          // The month takes the focus at once, so a key pressed straight after lands on it.
          flushSync(() => {
            grid.onFocusedChange(next);
          });
          document
            .querySelector<HTMLElement>(`#${CSS.escape(grid.gridId)} [tabindex="0"]`)
            ?.focus();
        }
      }}
    >
      {shortName(month)}
      <span className="sr-only"> {String(month.year)}</span>
    </Button>
  );
}

/** The year with its previous and next, its months, and Clear where the field may be emptied. */
function MonthGrid(grid: MonthGridProps): ReactElement {
  const { focused, onFocusedChange, onClear } = grid;
  const { year } = focused;
  return (
    <div className="flex w-56 flex-col gap-2">
      <YearHeader focused={focused} onFocusedChange={onFocusedChange} bounds={grid.bounds} />
      <fieldset
        id={grid.gridId}
        aria-label={`Months of ${String(year)}`}
        className="grid grid-cols-3 gap-1"
      >
        {months.map((number) => (
          <MonthButton
            key={number}
            month={Temporal.PlainYearMonth.from({ month: number, year })}
            grid={grid}
          />
        ))}
      </fieldset>
      <PickerClear onClear={onClear} empty={grid.current === null} />
    </div>
  );
}

/** The popover's grid, which takes the focus on its focused month as it opens, and Clear for a clearable field. */
function MonthPopup({
  label,
  clearable,
  onChoose,
  ...grid
}: Omit<MonthGridProps, "gridId" | "onClear" | "onChoose"> & {
  /** The name of the popover's dialog. */
  readonly label: string;
  readonly clearable: boolean;
  readonly onChoose: (month: Temporal.PlainYearMonth | null) => void;
}): ReactElement {
  const gridId = useId();
  return (
    <PopoverContent
      align="start"
      aria-label={label}
      className="w-auto"
      initialFocus={() =>
        document.querySelector<HTMLElement>(`#${CSS.escape(gridId)} [tabindex="0"]`) ?? true
      }
    >
      <MonthGrid
        {...grid}
        gridId={gridId}
        onChoose={onChoose}
        onClear={
          clearable
            ? () => {
                onChoose(null);
              }
            : undefined
        }
      />
    </PopoverContent>
  );
}

export { MonthPopup };
export type { MonthBounds };
