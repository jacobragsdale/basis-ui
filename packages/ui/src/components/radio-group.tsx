/* RadioGroup and RadioGroupItem, from shadcn's Base UI source in its nova style: Base UI's radio group, whose arrow keys
 * move the choice between its items.
 *
 * Changed from shadcn: each item is a 24 px target, `min-h-target` by `min-w-target`, with shadcn's 16 px circle drawn
 * inside it, as Checkbox is, so the target holds in the compact density; the circle takes the focus ring and the
 * invalid outline through `group-*` classes, and the `dark:` classes are gone. */

import { Radio as RadioPrimitive } from "@base-ui/react/radio";
import { RadioGroup as RadioGroupPrimitive } from "@base-ui/react/radio-group";
import { cn } from "cn";
import type { ReactElement } from "react";

/** RadioGroup's props: Base UI's, whose `value`, `defaultValue` and `onValueChange` take `TValue`. */
type RadioGroupProps<TValue extends string = string> = RadioGroupPrimitive.Props<TValue> & {
  readonly className?: string;
};

/** RadioGroupItem's props: Base UI's radio, whose `value` is a `TValue`. */
type RadioGroupItemProps<TValue extends string = string> = RadioPrimitive.Root.Props<TValue> & {
  readonly className?: string;
};

/** A set of radio items, one of which is chosen. Name it with `aria-labelledby` pointing at its legend or label. Its
 * `value`, `defaultValue` and `onValueChange` take one type, `TValue`, so a group of `"buy" | "sell"` hands
 * `onValueChange` a side, and each item's `value` is one when typed as `RadioGroupItem<Side>`.
 *
 * @use For one choice of a few, about two to five, that should all show at once. For more, use Select; for a choice
 * that changes a view at once, ToggleGroup.
 * @see FieldSet, FieldLegend, FieldLabel, Label, Select, ToggleGroup
 *
 * @example
 * ```tsx
 * import { Field, FieldLabel, RadioGroup, RadioGroupItem } from "@basis/ui";
 *
 * <RadioGroup defaultValue="buy" aria-label="Side">
 *   <Field orientation="horizontal">
 *     <RadioGroupItem id="side-buy" value="buy" />
 *     <FieldLabel htmlFor="side-buy">Buy</FieldLabel>
 *   </Field>
 *   <Field orientation="horizontal">
 *     <RadioGroupItem id="side-sell" value="sell" />
 *     <FieldLabel htmlFor="side-sell">Sell</FieldLabel>
 *   </Field>
 * </RadioGroup>;
 * ```
 */
function RadioGroup<TValue extends string>({
  className,
  ...props
}: RadioGroupProps<TValue>): ReactElement {
  return (
    <RadioGroupPrimitive<TValue>
      data-slot="radio-group"
      className={cn("grid w-full gap-2", className)}
      {...props}
    />
  );
}

/** One choice in a RadioGroup, named by a `<label>` around it or a `Label` whose `htmlFor` is its `id`. */
function RadioGroupItem<TValue extends string>({
  className,
  ...props
}: RadioGroupItemProps<TValue>): ReactElement {
  return (
    <RadioPrimitive.Root<TValue>
      data-slot="radio-group-item"
      className={cn(
        "peer group/radio-group-item relative inline-flex size-(--control-md-icon) min-h-target min-w-target shrink-0 items-center justify-center rounded-full outline-none data-disabled:cursor-not-allowed data-disabled:opacity-disabled",
        className,
      )}
      {...props}
    >
      <span
        data-slot="radio-group-circle"
        className="relative flex aspect-square size-(--control-md-icon) shrink-0 rounded-full border border-input transition-colors group-focus-visible/radio-group-item:border-ring group-focus-visible/radio-group-item:outline-solid group-focus-visible/radio-group-item:outline group-focus-visible/radio-group-item:outline-offset-(--focus-offset) group-focus-visible/radio-group-item:outline-ring group-has-[:focus-visible]/field-label:outline-none group-aria-invalid/radio-group-item:border-destructive group-aria-invalid/radio-group-item:outline-destructive group-data-checked/radio-group-item:border-primary group-data-checked/radio-group-item:bg-primary group-data-checked/radio-group-item:text-primary-foreground group-has-[:focus-visible]/field-label:group-data-unchecked/radio-group-item:border-input"
      >
        <RadioPrimitive.Indicator
          data-slot="radio-group-indicator"
          className="flex size-(--control-md-icon) items-center justify-center"
        >
          <span className="absolute top-1/2 left-1/2 size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary-foreground" />
        </RadioPrimitive.Indicator>
      </span>
    </RadioPrimitive.Root>
  );
}

export { RadioGroup, RadioGroupItem };
export type { RadioGroupItemProps, RadioGroupProps };
