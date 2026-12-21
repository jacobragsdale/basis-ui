/* FilterChip: one filter that is on, or one value the user added, with a button that removes it. */

import { cn } from "cn";
import { XIcon } from "lucide-react";
import { useId } from "react";
import type { ComponentProps, ReactElement, ReactNode } from "react";

import { Button } from "./button.tsx";

interface FilterChipProps extends Omit<ComponentProps<"span">, "children"> {
  /** What the chip stands for, such as "Desk: Rates", which also names its button: "Remove Desk: Rates". */
  readonly children: ReactNode;
  /** Removes the filter or the value. */
  readonly onRemove: () => void;
}

/** Moves the focus from a chip about to go to the button of the one after it, or else before it, so that a keyboard
 * user can remove several. */
function focusNeighbour(chip: Element | null): void {
  const neighbour = [chip?.nextElementSibling, chip?.previousElementSibling].find(
    (sibling) => sibling?.matches("[data-slot=filter-chip]") === true,
  );
  neighbour?.querySelector("button")?.focus();
}

/** A filter that is on, or a value the user added, with a button that removes it.
 *
 * @use For the filters a list is narrowed by, in a row that wraps above it, and for the values a form has collected.
 * To choose several values from a list, use Combobox with ComboboxChips; for a status or a count, Badge.
 * @see SearchInput, Badge, ComboboxChips
 *
 * @example
 * ```tsx
 * import { FilterChip } from "@basis/ui";
 *
 * <div className="flex flex-wrap gap-1.5">
 *   {desks.map((desk) => (
 *     <FilterChip key={desk} onRemove={() => setDesks(desks.filter((other) => other !== desk))}>
 *       Desk: {desk}
 *     </FilterChip>
 *   ))}
 * </div>;
 * ```
 */
function FilterChip({ children, className, onRemove, ...props }: FilterChipProps): ReactElement {
  const id = useId();
  return (
    <span
      data-slot="filter-chip"
      className={cn(
        "inline-flex min-h-target w-fit max-w-full items-center gap-1 rounded-md bg-secondary pl-2 text-xs font-medium text-secondary-foreground",
        className,
      )}
      {...props}
    >
      <span id={`${id}text`} className="min-w-0 truncate">
        {children}
      </span>
      <Button
        id={`${id}remove`}
        variant="ghost"
        size="icon-xs"
        aria-label="Remove"
        aria-labelledby={`${id}remove ${id}text`}
        onClick={(event) => {
          focusNeighbour(event.currentTarget.closest("[data-slot=filter-chip]"));
          onRemove();
        }}
      >
        <XIcon />
      </Button>
    </span>
  );
}

export { FilterChip };
export type { FilterChipProps };
