/* What a failed submit leaves on a form on TanStack Form: a 422's errors on the fields they name, or, for a failure
 * the fields cannot hold, a form error, so the submit fails and the page shows the error itself. A form's
 * `onSubmitAsync` returns it; each field's errors then show under it, as the schema's do. `submitTo` writes the whole
 * `onSubmitAsync` from the form's schema and the send, so a page names its fields once, in the schema.
 *
 * TanStack Form keeps what `onSubmitAsync` returns for a field in the field's `errorMap.onSubmit`, and clears it only
 * when that field changes. Its `handleSubmit` stops before any submit validator while a field holds an error, so a
 * form the API refused would not be sent again until the user changed the very field it named, although the API
 * judges the request whole and another field's change may answer it. The next submit clears them instead: once the
 * form has given the API's errors, it watches the form's submission count, and when a submit starts, before the form
 * checks its fields, it clears the errors the last answer put on them, and the schema's own errors still stop the
 * submit. The answer to that submit places its own. */

import { z } from "zod";

import { isApiError } from "./fetch.ts";
import { httpStatus } from "./http-status.ts";
import { fieldErrors, fieldName } from "./problem.ts";

/** What `onSubmitAsync` returns for a failure: a form error's text, or the errors of the fields a 422 names. */
type SubmitErrors = string | { readonly fields: Record<string, readonly string[]> };

/** A form's fields: the form's Zod object schema, whose shape names them, or their names. */
type FormFields = z.ZodObject | ReadonlySet<string> | readonly string[];

/** The names of a form's fields. */
function namesOf(fields: FormFields): ReadonlySet<string> {
  return fields instanceof z.ZodObject ? new Set(Object.keys(fields.shape)) : new Set(fields);
}

/** The form's own field a field's name starts in: `legs` for `legs[0].price` or `legs.0`, the name itself for a field
 * of the form's top level. */
function topField(name: string): string {
  return /^[^.[]*/u.exec(name)?.[0] ?? name;
}

/** A 422's errors by the field each names, or `undefined` when the form's fields cannot hold the failure: any failure
 * but a 422, a 422 that names no field, and one that names a field the form does not have. A field within one of the
 * form's own, such as `legs[0].price` in a form with `legs`, is the form's. `fields` is the form's schema, whose shape
 * names its fields, or their names. */
function errorsOnFields(
  error: unknown,
  fields: FormFields,
): Record<string, readonly string[]> | undefined {
  if (!isApiError(error, httpStatus.unprocessableContent)) {
    return undefined;
  }
  const known = namesOf(fields);
  const named = [...fieldErrors(error.problem)];
  return named.length > 0 && named.every(([name]) => known.has(topField(name)))
    ? Object.fromEntries(named)
    : undefined;
}

/** What of TanStack Form's `FormApi` a submit's errors use: its state's count of submits, a subscription to it, and
 * `setErrorMap`, through which they are cleared. A form's `onSubmitAsync` is given it as `formApi`. */
interface SubmittedForm {
  /** The form's state, with how many times it was submitted. */
  readonly state: { readonly submissionAttempts: number };
  /** The store of that state, which tells a subscriber each change. */
  readonly store: {
    readonly subscribe: (listener: (state: { readonly submissionAttempts: number }) => void) => {
      readonly unsubscribe: () => void;
    };
  };
  /** Sets the form's errors; `{ onSubmit: { fields: {} } }` clears those of the last submit from every field. */
  readonly setErrorMap: (errorMap: {
    readonly onSubmit: { readonly fields: Readonly<Record<string, never>> };
  }) => void;
}

/** Clears the errors a submit put on `form`'s fields, and its form error, once the next submit starts, before the
 * form checks its fields: TanStack Form clears a field's submit errors only when that field changes, and sends nothing
 * while any field holds one. A reset clears them too. */
function clearOnNextSubmit(form: SubmittedForm): void {
  const attempts = form.state.submissionAttempts;
  const watching = form.store.subscribe(({ submissionAttempts }) => {
    if (submissionAttempts !== attempts) {
      watching.unsubscribe();
      form.setErrorMap({ onSubmit: { fields: {} } });
    }
  });
}

/** What a failed submit leaves on the form: the errors of the fields a 422 names, or `message`, a form error, for a
 * failure they cannot hold, which the page shows with ErrorAlert. Given the `formApi` its `onSubmitAsync` was called
 * with as `form`, it clears them once the form is submitted again, as `submitTo` does, so a refused form can be sent
 * again whichever field changed. */
function submitErrors(
  error: unknown,
  {
    fields,
    message,
    form,
  }: {
    readonly fields: FormFields;
    readonly message: string;
    readonly form?: SubmittedForm | undefined;
  },
): SubmitErrors {
  const named = errorsOnFields(error, fields);
  if (form !== undefined) {
    clearOnNextSubmit(form);
  }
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

/** What a value the schema refuses at submit leaves on the form, as a check only the whole value meets, such as a
 * refinement across fields, can: each issue on the field its path names, or `message`, a form error, when an issue
 * names none. Nothing is sent. */
function issuesOnFields(issues: readonly z.core.$ZodIssue[], message: string): SubmitErrors {
  if (issues.some((issue) => issue.path.length === 0)) {
    return message;
  }
  const byField: Record<string, string[]> = {};
  for (const issue of issues) {
    const name = fieldName(
      issue.path.map((segment) => (typeof segment === "symbol" ? String(segment) : segment)),
    );
    byField[name] = [...(byField[name] ?? []), issue.message];
  }
  return { fields: byField };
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
 * null} />`; a refusal the page can answer, such as a 409 for a record changed since the form opened, gives that
 * ErrorAlert an `action` while `isApiError(mutation.error, httpStatus.conflict)`. A field's error from the API goes
 * once the user changes that field, and every error from the API once the form is submitted again, so a refused form
 * is sent again whichever field changed, or none; the schema's own errors still stop a submit. The answer to it places
 * its own. A value the schema refuses at submit, as a refinement across fields may, is sent nowhere: its issues land
 * on the fields they name, or are the form's own error, `message`.
 *
 * @use For every form that sends to an API, as `validators: { onChange: schema, onSubmitAsync: submitTo(schema,
 * send) }`. For a failure placed by hand, use submitErrors.
 * @see submitErrors, errorsOnFields, fieldErrors, ErrorAlert, isApiError */
function submitTo<TSchema extends z.ZodObject>(
  schema: TSchema,
  send: (data: z.output<TSchema>) => Promise<unknown>,
  { message = "It was not sent." }: SubmitToOptions = {},
): (submit: {
  readonly value: z.input<TSchema>;
  readonly formApi?: SubmittedForm | undefined;
}) => Promise<SubmitErrors | undefined> {
  return async ({ value, formApi }) => {
    const parsed = schema.safeParse(value);
    if (!parsed.success) {
      if (formApi !== undefined) {
        clearOnNextSubmit(formApi);
      }
      return issuesOnFields(parsed.error.issues, message);
    }
    const { data } = parsed;
    const outcome = await outcomeOf(async () => send(data));
    return outcome.failed
      ? submitErrors(outcome.error, { fields: schema, form: formApi, message })
      : undefined;
  };
}

export { errorsOnFields, submitErrors, submitTo };
export type { FormFields, SubmitErrors, SubmitToOptions, SubmittedForm };
