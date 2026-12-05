/* The form fields for a time, a month and a range of days, each held as the ISO 8601 text a generated schema declares,
 * on TimeInput, MonthPicker and DateRangePicker, and bound to a TanStack Form field as FormDateField binds a date. */

import type { ReactElement } from "react";

import type { Calendar } from "#dates/calendar.ts";
import type { DateRangePreset } from "./date-range-presets.ts";
import { DateRangePicker } from "./date-range-picker.tsx";
import { Field, FieldDescription, FieldError, FieldLabel } from "./field.tsx";
import { hold, holdEmpty, useFieldParts, useResets } from "./form-field-parts.ts";
import type { FieldBinding, FormFieldProps } from "./form-field-parts.ts";
import { MonthPicker } from "./month-picker.tsx";
import { TimeInput } from "./time-input.tsx";
import { timeText } from "./time-text.ts";

/** The line under a field's control that says what to enter, when it has one. */
function DescriptionLine({
  id,
  description,
}: {
  readonly id: string;
  readonly description: string | undefined;
}): ReactElement | null {
  return description === undefined ? null : (
    <FieldDescription id={`${id}-description`}>{description}</FieldDescription>
  );
}

/** A Temporal value read from the ISO 8601 text a field holds, or `null` for none or text that reads as none. */
function readOr<TValue>(
  text: string | null | undefined,
  read: (held: string) => TValue,
): TValue | null {
  try {
    return text === undefined || text === null || text === "" ? null : read(text);
  } catch {
    return null;
  }
}

/** FormTimeField's props: a field that holds a time as ISO 8601 text, `09:30` or `09:30:15` with `seconds`, `""` while
 * empty unless it says `optional` or `nullable`. */
type FormTimeFieldProps = FormFieldProps &
  FieldBinding<string> & {
    /** The earliest time it takes; midnight unless set. */
    readonly min?: Temporal.PlainTime | undefined;
    /** The latest time it takes; 23:59 unless set. */
    readonly max?: Temporal.PlainTime | undefined;
    /** The minutes Up and Down step by; 1 unless set. */
    readonly step?: number | undefined;
    /** Whether it takes and holds seconds; hours and minutes unless set. */
    readonly seconds?: boolean | undefined;
  };

/** A time of day, such as a cut-off, on TimeInput, held as ISO 8601 text, `09:30`, as `z.iso.time()` takes it.
 *
 * @use For a cut-off or a settlement time in a form on TanStack Form. For a date, use FormDateField.
 * @see TimeInput, FormDateField
 *
 * @example
 * ```tsx
 * import { FormTimeField } from "@basis/ui";
 *
 * // In a page, the field is `form.Field`'s render argument, for a field of `z.iso.time()`.
 * const field = {
 *   handleBlur: () => undefined,
 *   handleChange: (_value: string) => undefined,
 *   name: "cut_off",
 *   state: { meta: { errors: [], isTouched: false }, value: "15:00" },
 * };
 *
 * <FormTimeField field={field} label="Cut-off" step={15} max={Temporal.PlainTime.from("17:00")} />;
 * ```
 */
function FormTimeField({
  label,
  description,
  id,
  size,
  min,
  max,
  step,
  seconds = false,
  ...binding
}: FormTimeFieldProps): ReactElement {
  const parts = useFieldParts(binding.field, id);
  const resets = useResets(binding.field.state.meta.isTouched);
  return (
    <Field data-invalid={parts.invalid}>
      <FieldLabel htmlFor={parts.id}>{label}</FieldLabel>
      <TimeInput
        key={resets}
        id={parts.id}
        size={size}
        name={binding.field.name}
        value={readOr(binding.field.state.value, (text) => Temporal.PlainTime.from(text))}
        min={min}
        max={max}
        step={step}
        seconds={seconds}
        onValueChange={(time) => {
          if (time === null) {
            holdEmpty(binding, "");
          } else {
            hold(binding, timeText(time, seconds));
          }
        }}
        onBlur={binding.field.handleBlur}
        aria-invalid={parts.invalid}
        aria-describedby={`${parts.id}-description`}
        errors={parts.errors}
      />
      <DescriptionLine id={parts.id} description={description} />
    </Field>
  );
}

/** FormMonthField's props: a field that holds a month as ISO 8601 text, `2026-10`, `""` while empty unless it says
 * `optional` or `nullable`. */
type FormMonthFieldProps = FormFieldProps &
  FieldBinding<string> & {
    /** The earliest month it takes; none unless set. */
    readonly min?: Temporal.PlainYearMonth | undefined;
    /** The latest month it takes; none unless set. */
    readonly max?: Temporal.PlainYearMonth | undefined;
  };

/** A month, such as a statement's, on MonthPicker, held as ISO 8601 text, `2026-10`; its popover's Clear empties it.
 *
 * @use For a statement's or a report's month in a form on TanStack Form. For a day, use FormDateField.
 * @see MonthPicker, FormDateField, FormDateRangeField
 */
function FormMonthField({
  label,
  description,
  id,
  size,
  min,
  max,
  ...binding
}: FormMonthFieldProps): ReactElement {
  const parts = useFieldParts(binding.field, id);
  return (
    <Field data-invalid={parts.invalid}>
      <FieldLabel htmlFor={parts.id}>{label}</FieldLabel>
      <MonthPicker
        id={parts.id}
        size={size}
        value={readOr(binding.field.state.value, (text) => Temporal.PlainYearMonth.from(text))}
        min={min}
        max={max}
        clearable
        onValueChange={(month) => {
          if (month === null) {
            holdEmpty(binding, "");
          } else {
            hold(binding, month.toString());
          }
          binding.field.handleBlur();
        }}
        onBlur={binding.field.handleBlur}
        aria-invalid={parts.invalid}
        aria-describedby={parts.describedBy}
      />
      <DescriptionLine id={parts.id} description={description} />
      <FieldError id={`${parts.id}-error`} errors={parts.errors} />
    </Field>
  );
}

/** A range of days as a generated schema holds it: its first and last days as ISO 8601 text. */
interface DateRangeText {
  readonly start: string;
  readonly end: string;
}

/** FormDateRangeField's props: a field that holds a range's days as ISO 8601 text, or `undefined` or `null` while
 * empty when it says `optional` or `nullable`. A required range cannot be emptied: Clear leaves it as it was. */
type FormDateRangeFieldProps = FormFieldProps &
  FieldBinding<DateRangeText> & {
    /** The calendar whose business days it takes; SIFMA's unless set. */
    readonly calendar?: Calendar | undefined;
    /** The earliest date it takes; none unless set. */
    readonly min?: Temporal.PlainDate | undefined;
    /** The latest date it takes: `today` unless set, and none when `null`. */
    readonly max?: Temporal.PlainDate | null | undefined;
    /** Today, which the presets and the latest date count from; today in New York unless set, as a test sets it. */
    readonly today?: Temporal.PlainDate | undefined;
    /** The presets offered, in order; all nine unless set. */
    readonly presets?: readonly DateRangePreset[] | undefined;
  };

/** A range of business days, such as a report's period, on DateRangePicker, held as `{ start, end }` in ISO 8601
 * text.
 *
 * @use For a period in a form on TanStack Form, held as one field of two dates. For one date, use FormDateField; for
 * a month, FormMonthField.
 * @see DateRangePicker, FormDateField, FormMonthField
 */
function FormDateRangeField({
  label,
  description,
  id,
  size,
  calendar,
  min,
  max,
  today,
  presets,
  ...binding
}: FormDateRangeFieldProps): ReactElement {
  const parts = useFieldParts(binding.field, id);
  const held = binding.field.state.value;
  const start = readOr(held?.start, (text) => Temporal.PlainDate.from(text));
  const end = readOr(held?.end, (text) => Temporal.PlainDate.from(text));
  return (
    <Field data-invalid={parts.invalid}>
      <FieldLabel htmlFor={parts.id}>{label}</FieldLabel>
      <DateRangePicker
        id={parts.id}
        size={size}
        value={start === null || end === null ? null : { end, start }}
        calendar={calendar}
        min={min}
        max={max}
        today={today}
        presets={presets}
        onValueChange={(range) => {
          if (range === null) {
            holdEmpty(binding);
          } else {
            hold(binding, { end: range.end.toString(), start: range.start.toString() });
          }
          binding.field.handleBlur();
        }}
        onBlur={binding.field.handleBlur}
        aria-invalid={parts.invalid}
        aria-describedby={parts.describedBy}
      />
      <DescriptionLine id={parts.id} description={description} />
      <FieldError id={`${parts.id}-error`} errors={parts.errors} />
    </Field>
  );
}

export { FormDateRangeField, FormMonthField, FormTimeField };
export type { DateRangeText, FormDateRangeFieldProps, FormMonthFieldProps, FormTimeFieldProps };
