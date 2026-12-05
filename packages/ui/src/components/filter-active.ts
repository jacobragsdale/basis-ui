/* The filter bar's active filters, each with what its chip says, and the focus a clear moves to a filter's own
 * control when no chip is left to take it (filter-chips.tsx). */

import type { AnyFilterValue, FilterDefinition } from "./filter-definitions.ts";
import { filterValueText } from "./filter-text.ts";

/** One active filter, with what its chip says. */
interface ActiveFilter {
  readonly name: string;
  readonly label: string;
  readonly text: string;
}

/** The active filters, in the bar's order, each with what its chip says. */
function activeFilters(
  entries: readonly (readonly [string, FilterDefinition])[],
  values: Readonly<Record<string, AnyFilterValue | undefined>>,
): readonly ActiveFilter[] {
  return entries.flatMap(([name, definition]) => {
    const value = values[name];
    return value === undefined
      ? []
      : [{ label: definition.label, name, text: filterValueText(definition, value) }];
  });
}

/** Focuses the control of the filter `name` in `row`, the bar's controls in the order of `entries`: the element its
 * label names. */
function focusControl(
  row: HTMLElement | null,
  entries: readonly (readonly [string, FilterDefinition])[],
  name: string,
): void {
  const index = entries.findIndex(([each]) => each === name);
  const field = row?.querySelectorAll('[data-slot="filter"]')[index];
  const target = field?.querySelector("label")?.htmlFor;
  if (target !== undefined && target !== "") {
    row?.querySelector<HTMLElement>(`#${CSS.escape(target)}`)?.focus();
  }
}

export { activeFilters, focusControl };
export type { ActiveFilter };
