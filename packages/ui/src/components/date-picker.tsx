/* DatePicker: lightweight native date input styled with @basis/ui Input. */

import type { ComponentProps, ReactElement } from "react";

import { useControlled } from "./field-state.ts";
import { Input } from "./input.tsx";

interface DatePickerProps extends Omit<
  ComponentProps<typeof Input>,
  "type" | "value" | "defaultValue" | "onChange"
> {
  /** ISO calendar date (`YYYY-MM-DD`), or `null` or `""` when empty. Leave it out for an uncontrolled field. */
  readonly value?: string | null | undefined;
  /** The date an uncontrolled field starts with, as `value` takes it. */
  readonly defaultValue?: string | null | undefined;
  readonly onValueChange?: ((value: string | null) => void) | undefined;
}

function DatePicker({
  value,
  defaultValue = null,
  onValueChange,
  ...props
}: DatePickerProps): ReactElement {
  const [date, change] = useControlled({
    initial: () => defaultValue,
    onChange: onValueChange,
    same: (left, right) => left === right,
    value,
  });
  return (
    <Input
      type="date"
      data-slot="date-picker"
      value={date ?? ""}
      onChange={(event) => {
        change(event.target.value === "" ? null : event.target.value);
      }}
      {...props}
    />
  );
}

export { DatePicker };
export type { DatePickerProps };
