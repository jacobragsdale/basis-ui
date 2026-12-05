/* The form fields for options shown at once or several at a time: one of a few on RadioGroup, a setting on Switch, and
 * several of a short list on MultiSelect, each bound to a TanStack Form field as the others in form-fields.tsx are. */

import type { ReactElement } from "react";

import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "./field.tsx";
import type { FormSelectOption } from "./form-choice-fields.tsx";
import { hold, holdEmpty, useFieldParts } from "./form-field-parts.ts";
import type { FieldBinding, FormFieldProps } from "./form-field-parts.ts";
import { MultiSelect } from "./multi-select.tsx";
import { RadioGroup, RadioGroupItem } from "./radio-group.tsx";
import { Switch } from "./switch.tsx";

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

/** FormRadioField's props, for options whose values are `TOption`: a field that holds an option's value, or
 * `undefined` or `null` until one is chosen when it says `optional` or `nullable`. A required field may start as any
 * text, such as `""`, with no option chosen. */
type FormRadioFieldProps<TOption extends string = string> = Omit<FormFieldProps, "size"> &
  FieldBinding<TOption, string> & {
    /** The options, each its value and the words it shows, about two to five. */
    readonly options: readonly FormSelectOption<TOption>[];
  };

/** One of a few options, all shown at once on RadioGroup, such as a side or a settlement cycle. A choice cannot be
 * taken back once made, as a radio group's cannot; a field the schema lets be empty holds `undefined` or `null` until
 * one is chosen.
 *
 * @use For a choice of two to five options that should all show at once in a form on TanStack Form. For more, use
 * FormSelectField.
 * @see RadioGroup, FormSelectField
 *
 * @example
 * ```tsx
 * import { FormRadioField } from "@basis/ui";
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
 * <FormRadioField
 *   field={field}
 *   label="Side"
 *   options={[
 *     { label: "Buy", value: "buy" },
 *     { label: "Sell", value: "sell" },
 *   ]}
 * />;
 * ```
 */
function FormRadioField<TOption extends string>({
  label,
  description,
  id,
  options,
  ...binding
}: FormRadioFieldProps<TOption>): ReactElement {
  const parts = useFieldParts(binding.field, id);
  const held = binding.field.state.value;
  const chosen = options.find((option) => option.value === held);
  return (
    <FieldSet data-invalid={parts.invalid}>
      <FieldLegend id={`${parts.id}-legend`} variant="label">
        {label}
      </FieldLegend>
      <RadioGroup<string>
        id={parts.id}
        name={binding.field.name}
        value={chosen?.value ?? ""}
        onValueChange={(picked) => {
          const option = options.find(({ value }) => value === picked);
          if (option !== undefined) {
            hold(binding, option.value);
          }
        }}
        onBlur={binding.field.handleBlur}
        aria-labelledby={`${parts.id}-legend`}
        aria-invalid={parts.invalid}
        aria-describedby={parts.describedBy}
      >
        {options.map((option) => (
          <Field key={option.value} orientation="horizontal">
            <RadioGroupItem<string>
              id={`${parts.id}-${option.value}`}
              value={option.value}
              aria-invalid={parts.invalid}
            />
            <FieldLabel htmlFor={`${parts.id}-${option.value}`}>{option.label}</FieldLabel>
          </Field>
        ))}
      </RadioGroup>
      <DescriptionLine id={parts.id} description={description} />
      <FieldError id={`${parts.id}-error`} errors={parts.errors} />
    </FieldSet>
  );
}

/** FormSwitchField's props: a field that holds a flag, or `undefined` or `null` until it is set when it says
 * `optional` or `nullable`. */
type FormSwitchFieldProps = Omit<FormFieldProps, "size"> & FieldBinding<boolean>;

/** A setting, on or off, on Switch, its label beside it; off until set.
 *
 * @use For a setting a form submits that reads as on or off, such as "Auto-confirm". For a yes or no the user
 * agrees to, use FormCheckboxField.
 * @see Switch, FormCheckboxField
 */
function FormSwitchField({
  label,
  description,
  id,
  ...binding
}: FormSwitchFieldProps): ReactElement {
  const parts = useFieldParts(binding.field, id);
  return (
    <Field orientation="horizontal" data-invalid={parts.invalid}>
      <Switch
        id={parts.id}
        name={binding.field.name}
        checked={binding.field.state.value ?? false}
        onCheckedChange={(checked) => {
          hold(binding, checked);
        }}
        onBlur={binding.field.handleBlur}
        aria-invalid={parts.invalid}
        aria-describedby={parts.describedBy}
      />
      <FieldLabel htmlFor={parts.id}>{label}</FieldLabel>
      <DescriptionLine id={parts.id} description={description} />
      <FieldError id={`${parts.id}-error`} errors={parts.errors} />
    </Field>
  );
}

/** FormMultiSelectField's props, for options whose values are `TOption`: a field that holds a list of them, `[]`
 * while none is chosen unless it says `optional` or `nullable`. */
type FormMultiSelectFieldProps<TOption extends string = string> = FormFieldProps &
  FieldBinding<TOption[], readonly string[]> & {
    /** The options, each its value and the words it shows, in the order the list shows them. */
    readonly options: readonly FormSelectOption<TOption>[];
    /** What the options are, in the plural, for the count, such as "books"; "items" unless set. */
    readonly noun?: string | undefined;
    /** What the trigger says while none is chosen; "None" unless set. */
    readonly placeholder?: string | undefined;
  };

/** Several of a short list on MultiSelect, held in the options' order, such as the books a report covers.
 *
 * @use For an array of an enum's values in a form on TanStack Form. For one choice, use FormSelectField.
 * @see MultiSelect, FormSelectField
 */
function FormMultiSelectField<TOption extends string>({
  label,
  description,
  id,
  size,
  options,
  noun,
  placeholder,
  ...binding
}: FormMultiSelectFieldProps<TOption>): ReactElement {
  const parts = useFieldParts(binding.field, id);
  const held = binding.field.state.value ?? [];
  return (
    <Field data-invalid={parts.invalid}>
      <FieldLabel htmlFor={parts.id}>{label}</FieldLabel>
      <MultiSelect
        id={parts.id}
        size={size}
        options={options}
        noun={noun}
        placeholder={placeholder}
        value={options.filter((option) => held.includes(option.value)).map(({ value }) => value)}
        onValueChange={(chosen) => {
          if (chosen.length === 0) {
            holdEmpty(binding, []);
          } else {
            hold(binding, [...chosen]);
          }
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

export { FormMultiSelectField, FormRadioField, FormSwitchField };
export type { FormMultiSelectFieldProps, FormRadioFieldProps, FormSwitchFieldProps };
