/* The form's fields, bound to a TanStack Form field: a label, the control, a line that says what to enter, and the
 * field's errors, the schema's issues and the API's details, once it has been touched. A page that builds its form on
 * the schema orval generates passes each `form.Field`'s field to one of these, so no page writes the binding by hand.
 * They read the field as its API is shaped, so `@basis/ui` needs no form library of its own. */

import type { ReactElement } from "react";

import type { Suffixes } from "#format/parse.ts";

import { AmountInput } from "./amount-input.tsx";
import { AsOfDatePicker } from "./as-of-date-picker.tsx";
import { DatePicker } from "./date-picker.tsx";
import { Field, FieldDescription, FieldError, FieldLabel } from "./field.tsx";
import { hold, holdEmpty, useFieldParts, useResets } from "./form-field-parts.ts";
import type { FieldBinding, FormFieldProps } from "./form-field-parts.ts";
import { Input } from "./input.tsx";
import { Textarea } from "./textarea.tsx";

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

/** FormTextField's props: a field that holds any text, `""` while empty unless it says `optional` or `nullable`. A
 * field of a few values, such as an enum's, takes FormSelectField, since the input writes any text. */
type FormTextFieldProps = FormFieldProps &
  FieldBinding<string> & {
    /** The input's type: text unless set, an email address, or a date the browser's own picker takes. */
    readonly type?: "text" | "email" | "date" | undefined;
    /** An example of what to enter, such as "US91282CRF04". */
    readonly placeholder?: string | undefined;
  };

/** A text field: one line of text, or a date the browser picks when `type="date"`.
 *
 * @use For a text field of a form on TanStack Form, such as an ISIN. For an amount, use FormAmountField; for a date,
 * FormDateField; for a choice, FormSelectField.
 * @see FormAmountField, FormDateField, FormSelectField, Field, fieldErrors
 *
 * @controls
 * - textbox "{label}": the field, named by `label`; FormAmountField's and FormDateField's are textboxes too,
 *   FormSelectField's a combobox and FormCheckboxField's a checkbox.
 * - alert holding "{error}": the field's error, once it is touched and the form's schema refuses it; its
 *   description holds the error too, so `getByRole("textbox", { name: "ISIN", description: /Twelve/u })` finds it.
 *
 * @example
 * ```tsx
 * import { FormTextField } from "@basis/ui";
 *
 * // In a page, the field is `form.Field`'s render argument: `{(field) => <FormTextField field={field} ... />}`.
 * const field = {
 *   handleBlur: () => undefined,
 *   handleChange: (_value: string) => undefined,
 *   name: "security_id",
 *   state: { meta: { errors: [], isTouched: false }, value: "" },
 * };
 *
 * <FormTextField field={field} label="ISIN" description="Twelve capital letters and digits." />;
 * ```
 */
function FormTextField({
  label,
  description,
  id,
  size,
  type = "text",
  placeholder,
  ...binding
}: FormTextFieldProps): ReactElement {
  const parts = useFieldParts(binding.field, id);
  return (
    <Field data-invalid={parts.invalid}>
      <FieldLabel htmlFor={parts.id}>{label}</FieldLabel>
      <Input
        id={parts.id}
        size={size}
        name={binding.field.name}
        type={type}
        placeholder={placeholder}
        value={binding.field.state.value ?? ""}
        onBlur={binding.field.handleBlur}
        onChange={(event) => {
          const text = event.currentTarget.value;
          if (text === "") {
            holdEmpty(binding, "");
          } else {
            hold(binding, text);
          }
        }}
        aria-invalid={parts.invalid}
        aria-describedby={parts.describedBy}
      />
      <DescriptionLine id={parts.id} description={description} />
      <FieldError id={`${parts.id}-error`} errors={parts.errors} />
    </Field>
  );
}

/** FormTextareaField's props: a field that holds any text, `""` while empty unless it says `optional` or `nullable`. */
type FormTextareaFieldProps = Omit<FormFieldProps, "size"> &
  FieldBinding<string> & {
    /** An example of what to enter, such as "Why the trade was amended". */
    readonly placeholder?: string | undefined;
  };

/** Text of several lines, such as a trade's comment, on Textarea, which grows with it.
 *
 * @use For a comment or an instruction of several lines in a form on TanStack Form. For one line, use FormTextField.
 * @see Textarea, FormTextField
 */
function FormTextareaField({
  label,
  description,
  id,
  placeholder,
  ...binding
}: FormTextareaFieldProps): ReactElement {
  const parts = useFieldParts(binding.field, id);
  return (
    <Field data-invalid={parts.invalid}>
      <FieldLabel htmlFor={parts.id}>{label}</FieldLabel>
      <Textarea
        id={parts.id}
        name={binding.field.name}
        placeholder={placeholder}
        value={binding.field.state.value ?? ""}
        onBlur={binding.field.handleBlur}
        onChange={(event) => {
          const text = event.currentTarget.value;
          if (text === "") {
            holdEmpty(binding, "");
          } else {
            hold(binding, text);
          }
        }}
        aria-invalid={parts.invalid}
        aria-describedby={parts.describedBy}
      />
      <DescriptionLine id={parts.id} description={description} />
      <FieldError id={`${parts.id}-error`} errors={parts.errors} />
    </Field>
  );
}

/** What AmountInput writes: the number its text reads as, the text while it reads as no number, which
 * `amountSchema()` refuses with the reason, and `null` while empty, which `amountSchema()` refuses and `.nullable()`
 * takes. */
type AmountHeld = number | string | null;

/** FormAmountField's props: a field that holds what AmountInput writes, as `amountSchema()` takes it, or `undefined`
 * while empty when it says `optional`. A `z.number()` field does not compile: give the form `amountSchema()` for it,
 * whose output is the number. */
type FormAmountFieldProps = FormFieldProps &
  Exclude<FieldBinding<AmountHeld>, { readonly nullable: true }> & {
    /** The suffixes it reads; AmountInput's default unless set, `parSuffixes` for par. */
    readonly suffixes?: Suffixes | undefined;
    /** An example of what to enter, such as "5M". */
    readonly placeholder?: string | undefined;
    /** Optional non-blocking soft-limit check (fat-finger protection): returns a warning shown in the warning colour
     * when the parsed number crosses a desk threshold. */
    readonly warn?: ((value: number) => string | undefined) | undefined;
  };

/** An amount, read by AmountInput, so `1mm` is 1,000,000; its value is AmountInput's, which `amountSchema()` checks.
 *
 * @use For a face amount, a quantity or a price in a form on TanStack Form, or, with `suffixes={rateSuffixes}`, a rate
 * input, such as a yield or a spread typed in percent or basis points.
 * @see AmountInput, amountSchema, FormTextField
 */
function FormAmountField({
  label,
  description,
  id,
  size,
  suffixes,
  placeholder,
  warn,
  ...binding
}: FormAmountFieldProps): ReactElement {
  const parts = useFieldParts(binding.field, id);
  const held = binding.field.state.value ?? null;
  const warning =
    !parts.invalid && typeof held === "number" && Number.isFinite(held) ? warn?.(held) : undefined;
  return (
    <Field data-invalid={parts.invalid}>
      <FieldLabel htmlFor={parts.id}>{label}</FieldLabel>
      <AmountInput
        id={parts.id}
        size={size}
        name={binding.field.name}
        value={held}
        suffixes={suffixes}
        placeholder={placeholder}
        onValueChange={(value) => {
          if (value === null) {
            holdEmpty(binding, null);
          } else {
            hold(binding, value);
          }
        }}
        onBlur={binding.field.handleBlur}
        aria-invalid={parts.invalid}
        aria-describedby={`${parts.id}-description`}
        errors={parts.errors}
      />
      {warning === undefined ? null : (
        <output data-slot="field-warning" className="text-xs text-warning">
          {warning}
        </output>
      )}
      <DescriptionLine id={parts.id} description={description} />
    </Field>
  );
}
/** The ISO 8601 text a generated schema holds a date as, from a picker's date, and back. */
function dateOf(text: string): Temporal.PlainDate | null {
  try {
    return text === "" ? null : Temporal.PlainDate.from(text);
  } catch {
    return null;
  }
}
/** FormDateField's props: a field that holds ISO 8601 text, `""` while empty unless it says `optional` or `nullable`. */
type FormDateFieldProps = FormFieldProps &
  FieldBinding<string> & {
    /** Takes business days only, as AsOfDatePicker does, up to today unless `max` says otherwise. */
    readonly asOf?: boolean | undefined;
    /** The earliest date it takes; none unless set. */
    readonly min?: Temporal.PlainDate | undefined;
    /** The latest date it takes; none unless set, and today for an as-of date unless set, `null` for none. */
    readonly max?: Temporal.PlainDate | null | undefined;
    /** Today, which the picker counts from; today in New York unless set, as a test sets it. */
    readonly today?: Temporal.PlainDate | undefined;
  };

/** A date, held as the ISO 8601 text a generated schema declares, `""` while there is none unless it is `optional`
 * or `nullable`: DatePicker's for any date, or AsOfDatePicker's for the business day data is as of when `asOf`.
 *
 * @use For a settlement or maturity date in a form on TanStack Form.
 * @see DatePicker, AsOfDatePicker, FormTextField
 */
function FormDateField({
  label,
  description,
  id,
  size,
  asOf = false,
  min,
  max,
  today,
  ...binding
}: FormDateFieldProps): ReactElement {
  const parts = useFieldParts(binding.field, id);
  const resets = useResets(binding.field.state.meta.isTouched);
  const Picker = asOf ? AsOfDatePicker : DatePicker;
  return (
    <Field data-invalid={parts.invalid}>
      <FieldLabel htmlFor={parts.id}>{label}</FieldLabel>
      <Picker
        key={resets}
        id={parts.id}
        size={size}
        name={binding.field.name}
        value={dateOf(binding.field.state.value ?? "")}
        min={min}
        max={max}
        today={today}
        onValueChange={(date) => {
          if (date === null) {
            holdEmpty(binding, "");
          } else {
            hold(binding, date.toString());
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

export { FormAmountField, FormDateField, FormTextareaField, FormTextField };
export type {
  FormAmountFieldProps,
  FormDateFieldProps,
  FormTextareaFieldProps,
  FormTextFieldProps,
};
