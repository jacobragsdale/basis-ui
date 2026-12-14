/* DatePicker: lightweight native date input styled with @basis/ui Input. */

import type { ComponentProps, ReactElement } from "react";

import { Input } from "./input.tsx";

interface DatePickerProps extends Omit<
  ComponentProps<typeof Input>,
  "type" | "value" | "onChange"
> {
  /** ISO calendar date (`YYYY-MM-DD`) or `null` / `""` when empty. */
  readonly value?: string | null | undefined;
  readonly onValueChange?: ((value: string | null) => void) | undefined;
}

function DatePicker({ value, onValueChange, ...props }: DatePickerProps): ReactElement {
  return (
    <Input
      type="date"
      data-slot="date-picker"
      value={value ?? ""}
      onChange={(event) => {
        onValueChange?.(event.target.value === "" ? null : event.target.value);
      }}
      {...props}
    />
  );
}

export { DatePicker };
export type { DatePickerProps };
