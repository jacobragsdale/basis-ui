/* What a failed submit leaves on a form on TanStack Form: a 422's errors on the fields they name, or, for a failure
 * the fields cannot hold, a form error, so the submit fails and the page shows the error itself. A form's
 * `onSubmitAsync` returns it; each field's errors then show under it, as the schema's do. `submitTo` writes the whole
 * `onSubmitAsync` from the form's schema and the send, so a page names its fields once, in the schema. */

import { z } from "zod";

import { isApiError } from "./fetch.ts";
import { fieldErrors } from "./problem.ts";

/** The status of a request the API refused, whose problem names each field at fault. */
const unprocessableContent = 422;

/** What `onSubmitAsync` returns for a failure: a form error's text, or the errors of the fields a 422 names. */
type SubmitErrors = string | { readonly fields: Record<string, readonly string[]> };

/** A form's fields: the form's Zod object schema, whose shape names them, or their names. */
type FormFields = z.ZodObject | ReadonlySet<string> | readonly string[];

/** The names of a form's fields. */
function namesOf(fields: FormFields): ReadonlySet<string> {
  return fields instanceof z.ZodObject ? new Set(Object.keys(fields.shape)) : new Set(fields);
}

/** A 422's errors by the field each names, or `undefined` when the form's fields cannot hold the failure: any failure
 * but a 422, a 422 that names no field, and one that names a field the form does not have. `fields` is the form's
 * schema, whose shape names its fields, or their names. */
function errorsOnFields(
  error: unknown,
  fields: FormFields,
): Record<string, readonly string[]> | undefined {
  if (!isApiError(error) || error.status !== unprocessableContent) {
    return undefined;
  }
  const known = namesOf(fields);
  const named = [...fieldErrors(error.problem)];
  return named.length > 0 && named.every(([name]) => known.has(name))
    ? Object.fromEntries(named)
    : undefined;
}

/** What a failed submit leaves on the form: the errors of the fields a 422 names, or `message`, a form error, for a
 * failure they cannot hold, which the page shows with ErrorAlert. */
function submitErrors(
  error: unknown,
  { fields, message }: { readonly fields: FormFields; readonly message: string },
): SubmitErrors {
  const named = errorsOnFields(error, fields);
  return named === undefined ? message : { fields: named };
}

/** Whether `send` failed, and with what. */
async function outcomeOf(
  send: () => Promise<unknown>,
): Promise<{ readonly failed: false } | { readonly failed: true; readonly error: unknown }> {
  try {
    await send();
    return { failed: false };
  } catch (error) {
    return { error, failed: true };
  }
}

/** What `submitTo` says, besides the fields' errors. */
interface SubmitToOptions {
  /** The form error for a failure the fields cannot hold, which the page shows with ErrorAlert: "It was not sent."
   * unless set. */
  readonly message?: string | undefined;
}

/** A form's `onSubmitAsync`, from the form's Zod object schema and the send: it parses the form's value once with the
 * schema, hands `send` the parsed value, such as `async (data) => mutation.mutateAsync({ data })`, and leaves nothing
 * once it succeeds. A 422 whose errors each name a field of the schema's shape puts them on those fields; any other
 * failure, a 422 that names a field the form lacks among them, is the form's own error, `message`, and the page shows
 * the failure with `<ErrorAlert error={errorsOnFields(mutation.error, schema) === undefined ? mutation.error :
 * null} />`.
 *
 * @use For every form that sends to an API, as `validators: { onChange: schema, onSubmitAsync: submitTo(schema,
 * send) }`. For a failure placed by hand, use submitErrors.
 * @see submitErrors, errorsOnFields, fieldErrors, ErrorAlert */
function submitTo<TSchema extends z.ZodObject>(
  schema: TSchema,
  send: (data: z.output<TSchema>) => Promise<unknown>,
  { message = "It was not sent." }: SubmitToOptions = {},
): (submit: { readonly value: z.input<TSchema> }) => Promise<SubmitErrors | undefined> {
  return async ({ value }) => {
    const data = schema.parse(value);
    const outcome = await outcomeOf(async () => send(data));
    return outcome.failed ? submitErrors(outcome.error, { fields: schema, message }) : undefined;
  };
}

export { errorsOnFields, submitErrors, submitTo };
export type { FormFields, SubmitErrors, SubmitToOptions };
