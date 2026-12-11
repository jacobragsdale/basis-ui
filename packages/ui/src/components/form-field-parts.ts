/* What the form fields share: the shape of a TanStack Form field they read, the binding every one takes, which ties
 * the field's type to what the control writes into it, the props every one takes, and the ids and state of a field's
 * parts.
 *
 * A binding is typed by what its control writes, never by the field's own type: a field's `handleChange` must take
 * every value the control may write, so TypeScript's check of a parameter (contravariance) refuses a field that
 * cannot hold one, such as a `"Buy" | "Sell"` field for a text control, which writes any text, or a `number` field
 * for an amount, which writes the text it holds while that reads as no number. A new form binding is written the same
 * way: its props are `FormFieldProps & FieldBinding<Written, Shown>` and its own, it reads the field through
 * `binding.field`, and it writes only through `hold` and `holdEmpty`. */

import { useId, useState } from "react";
import type { ComponentProps } from "react";

import type { FieldError } from "./field.tsx";

type FieldErrors = NonNullable<ComponentProps<typeof FieldError>["errors"]>;

/** What a field component reads of a TanStack Form field, `form.Field`'s render argument: its name, value, errors and
 * whether it has been touched, and its handlers. `TValue` is what the field holds, and `TWritten` what its
 * `handleChange` must take, the field's value unless set: a form field types it by what its control writes. */
interface FormFieldApi<TValue, TWritten = TValue> {
  readonly name: string;
  readonly form?: { readonly state: { readonly submissionAttempts: number } } | undefined;
  readonly state: {
    readonly value: TValue;
    readonly meta: {
      readonly errors: FieldErrors;
      readonly isTouched: boolean;
      readonly isBlurred?: boolean | undefined;
    };
  };
  readonly handleChange: (value: TWritten) => void;
  readonly handleBlur: () => void;
}

/** Any TanStack Form field, whatever it holds, for what reads only its name and state. */
type AnyFormField = FormFieldApi<unknown, never>;

/** How a form field binds a TanStack Form field: the field, and how it is empty, as its schema says. A required field
 * holds what the control writes, `TWritten`, and is one whose value is a `TShown`, which the control shows; `optional`,
 * for `.optional()`, holds `undefined` while empty, so the form submits no such key; `nullable`, for `.nullable()` or
 * `.nullish()`, holds `null`. The field's `handleChange` must take what the control writes, and its value must be one
 * the control shows, so a field the schema lets be `undefined` or `null` must say so to compile. */
type FieldBinding<TWritten, TShown = TWritten> =
  | {
      /** The TanStack Form field, `form.Field`'s render argument, `null` while empty. */
      readonly field: FormFieldApi<TShown | null | undefined, TWritten | null>;
      /** Holds `null` while empty, as `.nullable()` and `.nullish()` take. */
      readonly nullable: true;
      readonly optional?: undefined;
    }
  | {
      /** The TanStack Form field, `form.Field`'s render argument, `undefined` while empty. */
      readonly field: FormFieldApi<TShown | undefined, TWritten | undefined>;
      /** Holds `undefined` while empty, so the form submits no such key, as `.optional()` takes. */
      readonly optional: true;
      readonly nullable?: undefined;
    }
  // Last, so that TypeScript, which reports a field that fits none against the last, names what a required field
  // must take.
  | {
      /** The TanStack Form field, `form.Field`'s render argument. */
      readonly field: FormFieldApi<TShown, TWritten>;
      readonly optional?: undefined;
      readonly nullable?: undefined;
    };

/** Gives the field what the control holds. */
function hold<TWritten, TShown>(binding: FieldBinding<TWritten, TShown>, value: TWritten): void {
  binding.field.handleChange(value);
}

/** What an optional field holds while empty, so the form submits no such key. */
const nothing = undefined;

/** Gives the field what it holds while empty: `null` for a nullable field, `undefined` for an optional one, and for a
 * required one `empty`, the control's own empty value, such as `""` for text, or nothing when the control has none,
 * as a select's placeholder, which a required field cannot go back to. */
function holdEmpty<TWritten, TShown>(
  binding: FieldBinding<TWritten, TShown>,
  ...empty: readonly [TWritten] | readonly []
): void {
  if (binding.nullable === true) {
    binding.field.handleChange(null);
  } else if (binding.optional === true) {
    binding.field.handleChange(nothing);
  } else if (empty.length === 1) {
    binding.field.handleChange(empty[0]);
  }
}

/** What every form field takes besides its field. */
interface FormFieldProps {
  /** The field's label. */
  readonly label: string;
  /** A line under the control that says what to enter, such as "Twelve capital letters and digits". */
  readonly description?: string | undefined;
  /** The control's id; one made from the field's name unless set. */
  readonly id?: string | undefined;
  /** The control's height: the select's default, or `sm` for a dense form. */
  readonly size?: "default" | "sm" | undefined;
}

/** The ids and state every form field shares: its control's id, its description's and error's, and whether it shows
 * as invalid, which it does once touched and in error. */
function useFieldParts(
  field: AnyFormField,
  id: string | undefined,
): {
  readonly id: string;
  readonly describedBy: string;
  readonly invalid: boolean;
  readonly errors: FieldErrors | undefined;
} {
  const own = useId();
  const controlId = id ?? `${own}-${field.name}`;
  const { errors, isBlurred, isTouched } = field.state.meta;
  const submitted = (field.form?.state.submissionAttempts ?? 0) > 0;
  const revealed = isBlurred === undefined ? isTouched : isBlurred || submitted;
  const invalid = revealed && errors.length > 0;
  return {
    describedBy: `${controlId}-description ${controlId}-error`,
    errors: invalid ? errors : undefined,
    id: controlId,
    invalid,
  };
}

/** How many times the field has been reset, which TanStack Form shows as the field no longer touched. A control that
 * keeps a draft of its own, such as a date the field refused, is keyed by it, so a reset clears the draft even where
 * the value it resets to is the one the field already held. */
function useResets(isTouched: boolean): number {
  const [seen, setSeen] = useState({ resets: 0, touched: isTouched });
  if (seen.touched !== isTouched) {
    setSeen({ resets: seen.resets + (isTouched ? 0 : 1), touched: isTouched });
  }
  return seen.resets;
}

export { hold, holdEmpty, useFieldParts, useResets };
export type { AnyFormField, FieldBinding, FieldErrors, FormFieldApi, FormFieldProps };
