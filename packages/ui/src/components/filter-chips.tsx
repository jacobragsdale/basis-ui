/* FilterBar's chips: one for each active filter, in words, whose button clears it, and "Clear all". Clearing removes
 * the button pressed, so the focus moves before it goes: to the next chip's button, else the one before, else the
 * cleared filter's own control, since "Clear all" goes with the last chip; "Clear all" moves it to the first cleared
 * filter's control. Each target stays in the page as the address changes. */

import { useRef } from "react";
import type { ReactElement } from "react";

import { XIcon } from "#vendor/lucide/x.tsx";

import { Button } from "./button.tsx";
import type { ActiveFilter } from "./filter-active.ts";

/** A chip: the filter in words, and the button that clears it. */
function FilterChip({
  filter,
  onClear,
}: {
  readonly filter: ActiveFilter;
  readonly onClear: () => void;
}): ReactElement {
  return (
    <li
      data-slot="filter-chip"
      className="flex h-(--control-sm-height) items-center gap-1 rounded-md bg-muted pl-(--control-sm-inset) text-xs text-foreground"
    >
      <span>
        <span className="font-medium">{filter.label}:</span> {filter.text}
      </span>
      <Button variant="ghost" size="icon-xs" aria-label={`Clear ${filter.label}`} onClick={onClear}>
        <XIcon />
      </Button>
    </li>
  );
}

/** Clears every filter, moving the focus first to the first cleared filter's control, since "Clear all" goes. */
function clearAll(
  active: readonly ActiveFilter[],
  {
    onClearAll,
    onFocusControl,
  }: { readonly onClearAll: () => void; readonly onFocusControl: (name: string) => void },
): void {
  const [first] = active;
  if (first !== undefined) {
    onFocusControl(first.name);
  }
  onClearAll();
}

/** The chips of the active filters, each clearing its own, and a button that clears them all. */
function FilterChips({
  active,
  onClear,
  onClearAll,
  onFocusControl,
}: {
  readonly active: readonly ActiveFilter[];
  readonly onClear: (name: string) => void;
  readonly onClearAll: () => void;
  /** Focuses the control of the filter by this name, for when no chip is left to take the focus. */
  readonly onFocusControl: (name: string) => void;
}): ReactElement {
  const list = useRef<HTMLUListElement>(null);
  /** Moves the focus off the chip at `index`, which is going. */
  const focusAfter = (index: number): void => {
    const buttons = list.current?.querySelectorAll<HTMLElement>('[data-slot="filter-chip"] button');
    const next = buttons?.[index + 1] ?? buttons?.[index - 1];
    const cleared = active[index];
    if (next !== undefined) {
      next.focus();
    } else if (cleared !== undefined) {
      onFocusControl(cleared.name);
    }
  };
  return (
    <div data-slot="filter-chips" className="flex flex-wrap items-center gap-2">
      <ul ref={list} aria-label="Active filters" className="flex flex-wrap items-center gap-2">
        {active.map((filter, index) => (
          <FilterChip
            key={filter.name}
            filter={filter}
            onClear={() => {
              focusAfter(index);
              onClear(filter.name);
            }}
          />
        ))}
      </ul>
      <Button
        variant="ghost"
        size="sm"
        onClick={() => {
          clearAll(active, { onClearAll, onFocusControl });
        }}
      >
        Clear all
      </Button>
    </div>
  );
}

export { FilterChips };
