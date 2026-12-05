/* The form fields for a choice: one of a few options on the browser's own select, and a flag on a checkbox, each
 * bound to a TanStack Form field as the others in form-fields.tsx are. */

import type { ReactElement } from "react";

import { Checkbox } from "./checkbox.tsx";
import { Field, FieldDescription, FieldError, FieldLabel } from "./field.tsx";
import { hold, holdEmpty, useFieldParts } from "./form-field-parts.ts";
import type { FieldBinding, FormFieldApi, FormFieldProps } from "./form-field-parts.ts";
import { NativeSelect, NativeSelectOption } from "./native-select.tsx";

/** The option that stands for no choice, `""` in the select: shown while the field holds none of the options, and
 * always for a field that may be left empty, so the choice can be taken back. */
function NoChoice({
  shown,
  placeholder,
}: {
  readonly shown: boolean;
  readonly placeholder: string;
}): ReactElement | null {
  return shown ? <NativeSelectOption value="">{placeholder}</NativeSelectOption> : null;
}

/** One option: the value the field holds when it is chosen, and the words it shows. */
interface FormSelectOption<TOption extends string> {
  readonly value: TOption;
  readonly label: string;
}

/** FormSelectField's props, for options whose values are `TOption`: a field that holds an option's value, or
 * `undefined` or `null` while empty when it says `optional` or `nullable`. A required field may start as any text,
 * such as `""`, which the placeholder stands for until an option is chosen. */
type FormSelectFieldProps<TOption extends string = string> = FormFieldProps &
  FieldBinding<TOption, string> & {
    /** The options, each its value and the words it shows. */
    readonly options: readonly FormSelectOption<TOption>[];
    /** What the select shows while the field holds none of the options. */
    readonly placeholder?: string | undefined;
  };

/** A choice of a few options, on the browser's own select, such as an enum a generated schema declares. A field that
 * starts with no choice holds `""`, which the placeholder stands for until an option is chosen. A field the schema
 * lets be empty says so, `optional` or `nullable`: it holds `undefined` or `null` while empty, and its placeholder
 * stays in the list, so the choice can be taken back.
 *
 * @use For a choice among a handful of options in a form on TanStack Form. For a long list, use Combobox.
 * @see NativeSelect, FormTextField
 *
 * @example
 * ```tsx
 * import { FormSelectField } from "@basis/ui";
 * import type { FormFieldApi } from "@basis/ui";
 *
 * // In a page, the field is `form.Field`'s render argument, typed by the form's values.
 * const field: FormFieldApi<"buy" | "sell"> = {
 *   handleBlur: () => undefined,
 *   handleChange: () => undefined,
 *   name: "side",
 *   state: { meta: { errors: [], isTouched: false }, value: "buy" },
 * };
 *
 * <FormSelectField
 *   field={field}
 *   label="Side"
 *   options={[
 *     { label: "Buy", value: "buy" },
 *     { label: "Sell", value: "sell" },
 *   ]}
 * />;
 * ```
 */
function FormSelectField<TOption extends string>({
  label,
  description,
  id,
  size,
  options,
  placeholder = "Choose…",
  ...binding
}: FormSelectFieldProps<TOption>): ReactElement {
  const parts = useFieldParts(binding.field, id);
  const held = binding.field.state.value;
  const chosen = options.find((option) => option.value === held);
  const required = binding.optional !== true && binding.nullable !== true;
  return (
    <Field data-invalid={parts.invalid}>
      <FieldLabel htmlFor={parts.id}>{label}</FieldLabel>
      <NativeSelect
        id={parts.id}
        size={size}
        name={binding.field.name}
        value={chosen?.value ?? ""}
        onBlur={binding.field.handleBlur}
        onChange={(event) => {
          const picked = event.currentTarget.value;
          const option = options.find(({ value }) => value === picked);
          if (option === undefined) {
            holdEmpty(binding);
          } else {
            hold(binding, option.value);
          }
        }}
        aria-invalid={parts.invalid}
        aria-describedby={parts.describedBy}
      >
        <NoChoice shown={chosen === undefined || !required} placeholder={placeholder} />
        {options.map((option) => (
          <NativeSelectOption key={option.value} value={option.value}>
            {option.label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {description === undefined ? null : (
        <FieldDescription id={`${parts.id}-description`}>{description}</FieldDescription>
      )}
      <FieldError id={`${parts.id}-error`} errors={parts.errors} />
    </Field>
  );
}

/** A flag, ticked or not, its label beside the box.
 *
 * @use For a yes or no in a form on TanStack Form, such as "Send a confirmation". For a setting that takes effect at
 * once, use Switch.
 * @see Checkbox, FormTextField
 */
function FormCheckboxField({
  field,
  label,
  description,
  id,
}: Omit<FormFieldProps, "size"> & {
  /** The TanStack Form field, `form.Field`'s render argument. */
  readonly field: FormFieldApi<boolean>;
}): ReactElement {
  const parts = useFieldParts(field, id);
  return (
    <Field orientation="horizontal" data-invalid={parts.invalid}>
      <Checkbox
        id={parts.id}
        name={field.name}
        checked={field.state.value}
        onCheckedChange={(checked) => {
          field.handleChange(checked);
        }}
        onBlur={field.handleBlur}
        aria-invalid={parts.invalid}
        aria-describedby={parts.describedBy}
      />
      <FieldLabel htmlFor={parts.id}>{label}</FieldLabel>
      {description === undefined ? null : (
        <FieldDescription id={`${parts.id}-description`}>{description}</FieldDescription>
      )}
      <FieldError id={`${parts.id}-error`} errors={parts.errors} />
    </Field>
  );
}

export { FormCheckboxField, FormSelectField };
export type { FormSelectFieldProps, FormSelectOption };
