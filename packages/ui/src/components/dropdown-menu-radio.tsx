/* Dropdown Menu's radio group and its options, from shadcn's Base UI source (its base-nova style), on Base UI's Menu,
 * whose `value`, `defaultValue`, `onValueChange` and each option's `value` take any value: here they take one type,
 * `TValue`, so a group of `"light" | "dark"` hands `onValueChange` one of them. Context Menu and Menubar draw their
 * radio groups with these. The option's classes are Dropdown Menu's item's, as dropdown-menu.tsx's header says. */

import { Menu as MenuPrimitive } from "@base-ui/react/menu";
import { cn } from "cn";
import type { ReactElement } from "react";

import { CheckIcon } from "#vendor/lucide/check.tsx";

/** DropdownMenuRadioGroup's props: Base UI's, whose `value`, `defaultValue` and `onValueChange` take any value,
 * declared here to take `TValue`, the value of each option. */
type DropdownMenuRadioGroupProps<TValue extends string = string> = Omit<
  MenuPrimitive.RadioGroup.Props,
  "value" | "defaultValue" | "onValueChange"
> & {
  /** The chosen option's value, while the app holds it. */
  readonly value?: TValue | undefined;
  /** The option chosen as it mounts, while the group holds which is chosen. */
  readonly defaultValue?: TValue | undefined;
  /** Called with the value of the option chosen. */
  readonly onValueChange?:
    | ((value: TValue, eventDetails: MenuPrimitive.RadioGroup.ChangeEventDetails) => void)
    | undefined;
};

/** DropdownMenuRadioItem's props: Base UI's, whose `value`, any value, is declared here as a `TValue`. */
type DropdownMenuRadioItemProps<TValue extends string = string> = Omit<
  MenuPrimitive.RadioItem.Props,
  "value"
> & {
  /** The value its group's `value` holds while it is chosen. */
  readonly value: TValue;
  readonly inset?: boolean;
};

/** Options of which one is chosen, each a DropdownMenuRadioItem. `value`, `defaultValue` and `onValueChange` take one
 * type, so a group of `"light" | "dark"` hands `onValueChange` one of them. */
function DropdownMenuRadioGroup<TValue extends string>(
  props: DropdownMenuRadioGroupProps<TValue>,
): ReactElement {
  return <MenuPrimitive.RadioGroup data-slot="dropdown-menu-radio-group" {...props} />;
}

/** One option of a DropdownMenuRadioGroup, with a check at its end when chosen. */
function DropdownMenuRadioItem<TValue extends string>({
  className,
  children,
  inset,
  ...props
}: DropdownMenuRadioItemProps<TValue>): ReactElement {
  return (
    <MenuPrimitive.RadioItem
      data-slot="dropdown-menu-radio-item"
      data-inset={inset}
      className={cn(
        "relative flex min-h-target min-w-target cursor-default items-center gap-(--control-md-gap) rounded-md py-1 pr-8 pl-(--control-md-inset-icon) text-sm outline-hidden select-none focus:bg-accent focus:text-accent-foreground focus:**:text-accent-foreground data-[inset=true]:pl-(--control-md-indent) data-disabled:pointer-events-none data-disabled:opacity-disabled [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-(--control-md-icon)",
        className,
      )}
      {...props}
    >
      <span
        className="pointer-events-none absolute right-2 flex items-center justify-center"
        data-slot="dropdown-menu-radio-item-indicator"
      >
        <MenuPrimitive.RadioItemIndicator>
          <CheckIcon />
        </MenuPrimitive.RadioItemIndicator>
      </span>
      {children}
    </MenuPrimitive.RadioItem>
  );
}

export { DropdownMenuRadioGroup, DropdownMenuRadioItem };
export type { DropdownMenuRadioGroupProps, DropdownMenuRadioItemProps };
