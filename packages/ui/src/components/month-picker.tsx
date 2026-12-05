/* MonthPicker: a month, such as a statement's or a report's, as a `Temporal.PlainYearMonth`. A button shows the month
 * and opens a popover with the year, its previous and next, and its twelve months as buttons, the chosen one pressed
 * and those outside the field's bounds disabled. The arrow keys move between the months, a row being a quarter, and
 * stop at a bound, so the month focused, the one Tab reaches, is always one the field takes; the grid opens on the
 * month, or this one, held within the bounds, and a year with no month the field takes cannot be stepped to. It is
 * drawn as a Select's trigger, with its sizes, as DateRangePicker is. With `clearable`, the popover offers Clear, which
 * empties the field and hands `onValueChange` `null`; without it, a month once chosen stays chosen, and
 * `onValueChange` is only ever handed a month. */

import { Popover as PopoverPrimitive } from "@base-ui/react/popover";
import { cn } from "cn";
import { useState } from "react";
import type { ComponentProps, ReactElement } from "react";

import type { VariantProps } from "#vendor/cva/cva.ts";
import { CalendarIcon } from "#vendor/lucide/calendar.tsx";

import { todayInNewYork } from "./date-picking.ts";
import { useControlled } from "./field-state.ts";
import { MonthPopup } from "./month-picker-grid.tsx";
import { clamped, monthName } from "./month-picker-months.ts";
import { Popover } from "./popover.tsx";
import { selectTriggerVariants as monthPickerVariants } from "./select-variants.ts";

interface MonthPickerBaseProps
  extends
    Omit<ComponentProps<"button">, "value" | "defaultValue" | "onChange" | "children" | "type">,
    VariantProps<typeof monthPickerVariants> {
  /** The month, or `null` for none. Leave it out for an uncontrolled field. */
  readonly value?: Temporal.PlainYearMonth | null | undefined;
  /** The month an uncontrolled field starts with; none unless set. */
  readonly defaultValue?: Temporal.PlainYearMonth | null | undefined;
  /** The earliest month the field takes; none unless set. */
  readonly min?: Temporal.PlainYearMonth | undefined;
  /** The latest month the field takes; none unless set. */
  readonly max?: Temporal.PlainYearMonth | undefined;
  /** The button's text while there is no month; "Pick a month" unless set. */
  readonly placeholder?: string | undefined;
  /** The name of the popover's dialog; "Choose a month" unless set. */
  readonly pickerLabel?: string | undefined;
}

/** A field that holds a month once one is chosen. */
interface MonthPickerChoosingProps {
  /** Whether the popover offers Clear, which empties the field; not unless set. */
  readonly clearable?: false | undefined;
  /** Called with the month when one is chosen. */
  readonly onValueChange?: ((value: Temporal.PlainYearMonth) => void) | undefined;
}

/** A field that may be emptied: the popover offers Clear. */
interface MonthPickerClearableProps {
  /** Whether the popover offers Clear, which empties the field. */
  readonly clearable: true;
  /** Called with the month when one is chosen, and with `null` when Clear empties the field. */
  readonly onValueChange?: ((value: Temporal.PlainYearMonth | null) => void) | undefined;
}

/** MonthPicker's props: with `clearable`, Clear empties the field and `onValueChange` is handed `null`. */
type MonthPickerProps = MonthPickerBaseProps &
  (MonthPickerChoosingProps | MonthPickerClearableProps);

/** The field's month and the popover's state. */
function useMonthField({
  value,
  defaultValue = null,
  min,
  max,
  onValueChange,
}: Pick<MonthPickerBaseProps, "value" | "defaultValue" | "min" | "max"> & {
  readonly onValueChange: (value: Temporal.PlainYearMonth | null) => void;
}): {
  readonly current: Temporal.PlainYearMonth | null;
  readonly open: boolean;
  readonly handleOpenChange: (open: boolean) => void;
  readonly focused: Temporal.PlainYearMonth;
  readonly handleFocusedChange: (month: Temporal.PlainYearMonth) => void;
  readonly handleChoose: (month: Temporal.PlainYearMonth | null) => void;
} {
  const [open, setOpen] = useState(false);
  const [current, change] = useControlled<Temporal.PlainYearMonth | null>({
    initial: () => defaultValue,
    onChange: onValueChange,
    same: (left, right) => (left === null || right === null ? left === right : left.equals(right)),
    value,
  });
  // The grid opens on the month, or this one, held within the bounds, so the month focused is one Tab reaches.
  const start = (): Temporal.PlainYearMonth =>
    clamped(current ?? todayInNewYork().toPlainYearMonth(), { max, min });
  const [focused, setFocused] = useState(start);
  return {
    current,
    focused,
    handleChoose: (month) => {
      change(month);
      setOpen(false);
    },
    handleFocusedChange: setFocused,
    handleOpenChange: (next) => {
      if (next) {
        setFocused(start());
      }
      setOpen(next);
    },
    open,
  };
}

/** A month field. Name it with a FieldLabel's `htmlFor` and this `id`, or with `aria-label`.
 *
 * @use For a month, such as a statement's or a report's period. For a day, use DatePicker; for a range of days,
 * DateRangePicker.
 * @see Field, FieldLabel, DatePicker, DateRangePicker
 *
 * @example
 * ```tsx
 * import { Field, FieldLabel, MonthPicker } from "@basis/ui";
 *
 * <Field>
 *   <FieldLabel htmlFor="statement">Statement month</FieldLabel>
 *   <MonthPicker id="statement" defaultValue={Temporal.PlainYearMonth.from("2026-10")} />
 * </Field>;
 * ```
 */
function MonthPicker({
  value,
  defaultValue,
  clearable,
  onValueChange,
  min,
  max,
  placeholder = "Pick a month",
  pickerLabel = "Choose a month",
  size = "default",
  className,
  ...props
}: MonthPickerProps): ReactElement {
  const field = useMonthField({
    defaultValue,
    max,
    min,
    onValueChange: (next) => {
      if (clearable === true) {
        onValueChange?.(next);
      } else if (next !== null) {
        onValueChange?.(next);
      }
    },
    value,
  });
  return (
    <Popover open={field.open} modal="trap-focus" onOpenChange={field.handleOpenChange}>
      <PopoverPrimitive.Trigger
        data-slot="month-picker"
        data-size={size}
        data-placeholder={field.current === null ? "" : undefined}
        className={cn(monthPickerVariants({ size }), className)}
        {...props}
      >
        <span>{field.current === null ? placeholder : monthName(field.current)}</span>
        <CalendarIcon />
      </PopoverPrimitive.Trigger>
      <MonthPopup
        label={pickerLabel}
        current={field.current}
        focused={field.focused}
        onFocusedChange={field.handleFocusedChange}
        onChoose={field.handleChoose}
        bounds={{ max, min }}
        clearable={clearable === true}
      />
    </Popover>
  );
}

export { MonthPicker };
export type { MonthPickerProps };
