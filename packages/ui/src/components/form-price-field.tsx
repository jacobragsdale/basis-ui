/* A Treasury price in a form: Price32Input bound to a TanStack Form field, as FormAmountField binds AmountInput, holding
 * what the input holds, which `price32Schema()` checks. */

import type { ReactElement } from "react";

import { Field, FieldDescription, FieldLabel } from "./field.tsx";
import { hold, holdEmpty, useFieldParts } from "./form-field-parts.ts";
import type { FieldBinding, FormFieldProps } from "./form-field-parts.ts";
import { Price32Input } from "./price-32-input.tsx";
import type { Price32Held } from "./price-32-input.tsx";

/** FormPrice32Field's props: a field that holds what Price32Input writes, as `price32Schema()` takes it, or `undefined`
 * while empty when it says `optional`. A `z.number()` field does not compile: give the form `price32Schema()` for it,
 * whose output is the price. */
type FormPrice32FieldProps = FormFieldProps &
  Exclude<FieldBinding<Price32Held>, { readonly nullable: true }> & {
    /** An example of what to enter, such as "99-16". */
    readonly placeholder?: string | undefined;
  };

/** A price in 32nds, read by Price32Input, so `99-16+` is 99.515625 and shows in 32nds once left; its value is
 * Price32Input's, which `price32Schema()` checks.
 *
 * @use For a Treasury price in a form on TanStack Form. For an amount or a rate, use FormAmountField.
 * @see Price32Input, price32Schema, FormAmountField
 *
 * @example
 * ```tsx
 * import { FormPrice32Field } from "@basis/ui";
 *
 * // In a page, the field is `form.Field`'s render argument, for a field of `price32Schema()`.
 * const field = {
 *   handleBlur: () => undefined,
 *   handleChange: (_value: number | string | null) => undefined,
 *   name: "price",
 *   state: { meta: { errors: [], isTouched: false }, value: 99.515625 },
 * };
 *
 * <FormPrice32Field field={field} label="Price" placeholder="99-16" />;
 * ```
 */
function FormPrice32Field({
  label,
  description,
  id,
  size,
  placeholder,
  ...binding
}: FormPrice32FieldProps): ReactElement {
  const parts = useFieldParts(binding.field, id);
  return (
    <Field data-invalid={parts.invalid}>
      <FieldLabel htmlFor={parts.id}>{label}</FieldLabel>
      <Price32Input
        id={parts.id}
        size={size}
        name={binding.field.name}
        value={binding.field.state.value ?? null}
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
      {description === undefined ? null : (
        <FieldDescription id={`${parts.id}-description`}>{description}</FieldDescription>
      )}
    </Field>
  );
}

export { FormPrice32Field };
export type { FormPrice32FieldProps };
