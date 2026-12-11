/* FormErrorSummary: aggregates invalid form fields into a single jump-to-field alert for long tickets and multi-section
 * forms, and exports `focusFirstInvalidField` to move focus automatically on failed submit. */

import type { ReactElement } from "react";

import { TriangleExclamationPointIcon } from "#vendor/lucide/triangle-exclamation-point.tsx";

import { Alert, AlertDescription, AlertTitle } from "./alert.tsx";
import { focusField } from "./form-focus.ts";

/** One invalid field shown in `FormErrorSummary`. */
interface SummaryFieldError {
  /** Field `name` attribute (or element `id`) to focus when clicked. */
  readonly name: string;
  /** Human-readable label shown before the message; defaults to `name` when omitted. */
  readonly label?: string | undefined;
  /** The validation error message. */
  readonly message: string;
}

interface FormErrorSummaryProps {
  /** Invalid fields to list; renders nothing while empty. */
  readonly errors: readonly SummaryFieldError[];
  /** Alert heading; defaults to a count such as "Fix 2 fields to continue". */
  readonly title?: string | undefined;
  /** Places the summary above or below the form. */
  readonly className?: string | undefined;
}

/** Summarizes invalid fields in a long form as one destructive alert whose links jump focus directly to each offending
 * control. Renders nothing when `errors` is empty.
 *
 * @use At the top or bottom of multi-section order tickets or settlement forms when submit validation fails. Pair with
 * `focusFirstInvalidField` inside your form's `onSubmitInvalid` handler.
 * @see ErrorAlert, Alert, FormTextField, FormAmountField
 *
 * @example
 * ```tsx
 * import { FormErrorSummary } from "@basis/ui";
 *
 * <FormErrorSummary
 *   errors={[{ label: "Face amount", message: "Enter an amount.", name: "face" }]}
 * />;
 * ```
 */
function FormErrorSummary({
  errors,
  title,
  className,
}: FormErrorSummaryProps): ReactElement | null {
  if (errors.length === 0) {
    return null;
  }
  const heading =
    title ?? `Fix ${String(errors.length)} ${errors.length === 1 ? "field" : "fields"} to continue`;
  return (
    <Alert variant="destructive" data-slot="form-error-summary" className={className}>
      <TriangleExclamationPointIcon />
      <AlertTitle>{heading}</AlertTitle>
      <AlertDescription>
        <ul className="list-disc space-y-1 pl-4">
          {errors.map(({ label, message, name }) => (
            <li key={`${name}:${message}`}>
              <button
                type="button"
                className="cursor-pointer text-left underline underline-offset-2 focus-visible:outline-solid focus-visible:outline focus-visible:outline-offset-(--focus-offset) focus-visible:outline-ring"
                onClick={() => {
                  focusField(name);
                }}
              >
                {label ?? name}: {message}
              </button>
            </li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  );
}

export { FormErrorSummary };
export type { FormErrorSummaryProps, SummaryFieldError };
