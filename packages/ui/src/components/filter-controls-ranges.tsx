/* A filter bar's ranges: of days, a DateRangePicker, its range written to the address as ISO 8601 dates, and of
 * numbers, from filter-number-range.tsx. They are one module apart from the bar's other controls, which
 * filter-controls.tsx loads only once a range of either kind is in the bar, since the picker, its calendar grid, the
 * business-day calendars and the amount parser weigh more than the rest of the bar. One module for both, not one
 * each: each lazy module splits the app's shared chunks further, and two cost the showcase's other routes about twice
 * what one does. */

import { useId } from "react";
import type { ReactElement } from "react";

import { DateRangePicker } from "./date-range-picker.tsx";
import { isDateRangeValue } from "./filter-definitions.ts";
import type { DateRangeFilter } from "./filter-definitions.ts";
import type { FilterControlProps } from "./filter-controls.tsx";
import { Field, FieldLabel } from "./field.tsx";

/** A range of days: a DateRangePicker, its range written as ISO 8601 dates. */
function DateRangeControl({
  definition,
  value,
  onChange,
}: FilterControlProps<DateRangeFilter>): ReactElement {
  const id = useId();
  const range = isDateRangeValue(value) ? value : undefined;
  return (
    <Field data-slot="filter" className="w-80">
      <FieldLabel htmlFor={id}>{definition.label}</FieldLabel>
      <DateRangePicker
        id={id}
        placeholder="Any dates"
        value={
          range === undefined
            ? null
            : {
                end: Temporal.PlainDate.from(range.end),
                start: Temporal.PlainDate.from(range.start),
              }
        }
        onValueChange={(next) => {
          onChange(
            next === null ? undefined : { end: next.end.toString(), start: next.start.toString() },
          );
        }}
        calendar={definition.calendar}
        min={definition.min}
        max={definition.max ?? null}
        presets={definition.presets}
      />
    </Field>
  );
}

export { DateRangeControl };
export { NumberRangeControl } from "./filter-number-range.tsx";
