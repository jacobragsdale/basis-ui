/* ToggleGroup and ToggleGroupItem, from @jacobragsdale/ui 1.5.1 (shadcn's Base UI source): Base UI's toggle group, a
 * row or column of toggles of which one, or with `multiple` several, are pressed; the arrow keys move between them.
 *
 * Changed from shadcn: without `multiple` the value is the pressed toggle's own, or null, where Base UI takes a list;
 * the gap between items is `--toggle-group-gap`, set from `spacing` in steps of the spacing scale and read by
 * `gap-(--toggle-group-gap)`, where shadcn used an arbitrary `gap-[--spacing(var(--gap))]`; `orientation` reaches Base
 * UI too, so the arrow keys follow a vertical group; shadcn's `data-horizontal` and `data-vertical` variants, which the
 * theme lacks, read `data-orientation`; and items outside a group keep their own variant and size.
 *
 * Both components take Toggle's `variant` and `size`, so they import Toggle's classes under their own names, which
 * `shadcn/no-restyle`'s errors then list. */

import { Toggle as TogglePrimitive } from "@base-ui/react/toggle";
import { ToggleGroup as ToggleGroupPrimitive } from "@base-ui/react/toggle-group";
import { cn } from "cn";
import { createContext, use } from "react";
import type { ReactElement } from "react";

import type { VariantProps } from "#vendor/cva/cva.ts";

// `@shadcn/lint` reads no type-only import, and this value import is how its errors on ToggleGroup list Toggle's variants and sizes.
import {
  toggleVariants as toggleGroupItemVariants,
  toggleVariants as toggleGroupVariants,
} from "./toggle-variants.ts";

/** A group's direction, Base UI's: `horizontal` or `vertical`. */
type Orientation = NonNullable<ToggleGroupPrimitive.Props["orientation"]>;

interface ToggleGroupSettings extends VariantProps<typeof toggleGroupVariants> {
  readonly spacing: number;
  readonly orientation: Orientation;
}

/** What a group tells its items: their look, and whether they join (spacing 0) or stand apart. */
const ToggleGroupContext = createContext<ToggleGroupSettings>({
  orientation: "horizontal",
  spacing: 2,
});

/** The pressed toggle of a group that takes one: its value, or null for none. */
interface SingleValue<TValue extends string> {
  readonly multiple?: false | undefined;
  /** The pressed toggle's value, or null for none, when the page holds it. */
  readonly value?: TValue | null | undefined;
  /** The value of the toggle pressed at first, when the group holds it itself. */
  readonly defaultValue?: TValue | null | undefined;
  /** Called with the pressed toggle's value, or with null once the user presses that toggle again. */
  readonly onValueChange?:
    | ((value: TValue | null, details: ToggleGroupPrimitive.ChangeEventDetails) => void)
    | undefined;
}

/** The parts of Base UI's props that hold a group's value, as a list of the toggles pressed. */
type ValueProps = "defaultValue" | "onValueChange" | "value";

/** The pressed toggles of a group that takes several, as a list of their values. */
interface ListValue<TValue extends string> {
  readonly multiple: true;
  /** The pressed toggles' values, when the page holds them. */
  readonly value?: readonly TValue[] | undefined;
  /** The values of the toggles pressed at first, when the group holds them itself. */
  readonly defaultValue?: readonly TValue[] | undefined;
  /** Called with the pressed toggles' values when any toggle changes. */
  readonly onValueChange?:
    | ((value: TValue[], details: ToggleGroupPrimitive.ChangeEventDetails) => void)
    | undefined;
}

/** ToggleGroup's props: the value of the toggle pressed, or with `multiple` the list of them, and its look and
 * spacing. */
type ToggleGroupProps<TValue extends string = string> = Omit<
  ToggleGroupPrimitive.Props<TValue>,
  ValueProps | "multiple"
> &
  (SingleValue<TValue> | ListValue<TValue>) &
  VariantProps<typeof toggleGroupVariants> & {
    readonly className?: string;
    /** The gap between the toggles, in steps of the spacing scale: 2 by default, and 0 joins them into one control. */
    readonly spacing?: number;
    /** Whether the toggles run in a row or a column, which the arrow keys follow: a row by default. */
    readonly orientation?: Orientation;
  };

/** ToggleGroupItem's props: Base UI's toggle, whose `value` is a `TValue`, and its look. */
type ToggleGroupItemProps<TValue extends string = string> = TogglePrimitive.Props<TValue> &
  VariantProps<typeof toggleGroupItemVariants> & { readonly className?: string };

/** One value as the list Base UI takes: none for null, and undefined where the group holds the value itself. */
function listOf<TValue extends string>(value: TValue | null | undefined): TValue[] | undefined {
  if (value === undefined) {
    return undefined;
  }
  return value === null ? [] : [value];
}

/** A group's value as Base UI takes it, a list whether the group takes one toggle or several. */
function listValue<TValue extends string>(
  props: SingleValue<TValue> | ListValue<TValue>,
): { readonly [Key in ValueProps]: ListValue<TValue>[Key] } {
  if (props.multiple === true) {
    const { defaultValue, onValueChange, value } = props;
    return { defaultValue, onValueChange, value };
  }
  const { defaultValue, onValueChange, value } = props;
  return {
    defaultValue: listOf(defaultValue),
    onValueChange: ([pressed = null], details) => {
      onValueChange?.(pressed, details);
    },
    value: listOf(value),
  };
}

/** A group of toggles in one look and size, of which one is pressed, or with `multiple` several. `spacing` is the gap
 * between them in steps of the spacing scale; at 0 they join into one control. Name the group with `aria-label`.
 *
 * @use For a set of toggles of which one, or several with `multiple`, are on, such as a chart's period. Pressing the
 * pressed toggle again gives null: ignore it where one must stay on. For a choice a form submits, use RadioGroup; for
 * actions, ButtonGroup.
 * @see Toggle, RadioGroup, ButtonGroup, Tabs
 *
 * @example
 * ```tsx
 * import { ToggleGroup, ToggleGroupItem } from "@basis/ui";
 *
 * <ToggleGroup variant="outline" defaultValue="1m" aria-label="Range">
 *   <ToggleGroupItem value="1m">1M</ToggleGroupItem>
 *   <ToggleGroupItem value="3m">3M</ToggleGroupItem>
 *   <ToggleGroupItem value="1y">1Y</ToggleGroupItem>
 * </ToggleGroup>;
 * ```
 */
function ToggleGroup<TValue extends string>({
  className,
  variant,
  size,
  spacing = 2,
  orientation = "horizontal",
  children,
  ...props
}: ToggleGroupProps<TValue>): ReactElement {
  const settings = { orientation, size, spacing, variant };
  return (
    <ToggleGroupPrimitive<TValue>
      data-slot="toggle-group"
      data-variant={variant}
      data-size={size}
      data-spacing={spacing}
      data-orientation={orientation}
      orientation={orientation}
      style={{ "--toggle-group-gap": `calc(var(--spacing) * ${spacing})` }}
      className={cn(
        "group/toggle-group flex w-fit flex-row items-center gap-(--toggle-group-gap) rounded-lg data-[orientation=vertical]:flex-col data-[orientation=vertical]:items-stretch data-[size=sm]:rounded-md",
        className,
      )}
      {...props}
      {...listValue(props)}
    >
      <ToggleGroupContext value={settings}>{children}</ToggleGroupContext>
    </ToggleGroupPrimitive>
  );
}

/** One toggle in a ToggleGroup, in the group's variant and size when the group sets them. */
function ToggleGroupItem<TValue extends string>({
  className,
  children,
  variant = "default",
  size = "default",
  ...props
}: ToggleGroupItemProps<TValue>): ReactElement {
  const context = use(ToggleGroupContext);
  const shownVariant = context.variant ?? variant;
  const shownSize = context.size ?? size;
  return (
    <TogglePrimitive<TValue>
      data-slot="toggle-group-item"
      data-variant={shownVariant}
      data-size={shownSize}
      data-spacing={context.spacing}
      className={cn(
        "shrink-0 group-data-[spacing=0]/toggle-group:rounded-none group-data-[spacing=0]/toggle-group:px-(--control-xs-inset) focus:z-raised focus-visible:z-raised group-data-[spacing=0]/toggle-group:has-data-[icon=inline-end]:pr-(--control-xs-inset-icon) group-data-[spacing=0]/toggle-group:has-data-[icon=inline-start]:pl-(--control-xs-inset-icon) group-data-[orientation=horizontal]/toggle-group:data-[spacing=0]:first:rounded-l-lg group-data-[orientation=vertical]/toggle-group:data-[spacing=0]:first:rounded-t-lg group-data-[orientation=horizontal]/toggle-group:data-[spacing=0]:last:rounded-r-lg group-data-[orientation=vertical]/toggle-group:data-[spacing=0]:last:rounded-b-lg group-data-[orientation=horizontal]/toggle-group:data-[spacing=0]:data-[variant=outline]:border-l-0 group-data-[orientation=vertical]/toggle-group:data-[spacing=0]:data-[variant=outline]:border-t-0 group-data-[orientation=horizontal]/toggle-group:data-[spacing=0]:data-[variant=outline]:first:border-l group-data-[orientation=vertical]/toggle-group:data-[spacing=0]:data-[variant=outline]:first:border-t",
        toggleGroupItemVariants({ size: shownSize, variant: shownVariant }),
        className,
      )}
      {...props}
    >
      {children}
    </TogglePrimitive>
  );
}

export { ToggleGroup, ToggleGroupItem };
export type { ToggleGroupItemProps, ToggleGroupProps };
