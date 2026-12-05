/* ErrorAlert: a failed query's or mutation's error, on a destructive Alert. It reads the problem details a basis API
 * answers (RFC 9457): the problem's title as the alert's, its detail, each field a 422 names, and the request's id for
 * support. A failure the API did not answer, such as a lost connection or a response its schema refused, gets words
 * of its own. It renders nothing while there is no error, so it sits beside the content it stands in for:
 *
 *   <ErrorAlert error={positions.error} onRetry={() => void positions.refetch()} />
 *
 * It offers one way forward at most: "Try again" for a failure that may pass, or an `action` of the page's own for a
 * refusal that asking again would only repeat, such as "Load the latest version" when a 409 says the record changed
 * since the form opened. The type takes one or the other, never both. */

import type { ReactElement } from "react";

import { describeError, fieldLine } from "#shell/describe-error.ts";
import { OctagonXIcon } from "#vendor/lucide/octagon-x.tsx";

import { Alert, AlertAction, AlertDescription, AlertTitle } from "./alert.tsx";
import { Button } from "./button.tsx";

/** A way forward from a refusal, drawn as the alert's button. */
interface ErrorAlertAction {
  /** The button's text, saying what it does, such as "Load the latest version". */
  readonly label: string;
  /** Called when the button is pressed. */
  readonly onClick: () => void;
}

interface ErrorAlertBase {
  /** The error to show, such as a query's or a mutation's `error`; with `null` or `undefined` nothing renders. */
  readonly error: unknown;
  /** Places the alert, as with `mb-4`; its look is fixed. */
  readonly className?: string | undefined;
}

/** An alert that may offer to try again. */
interface RetryErrorAlertProps extends ErrorAlertBase {
  /** Adds a "Try again" button that calls it, such as a query's `refetch`. Not with `action`. */
  readonly onRetry?: (() => void) | undefined;
  readonly action?: undefined;
}

/** An alert that may offer the page's own way forward. */
interface ActionErrorAlertProps extends ErrorAlertBase {
  readonly onRetry?: undefined;
  /** Adds a button of the page's own, `{ label, onClick }`, for a refusal that trying again would repeat, such as
   * `{ label: "Load the latest version", onClick: reload }` after a 409. Not with `onRetry`. */
  readonly action?: ErrorAlertAction | undefined;
}

type ErrorAlertProps = RetryErrorAlertProps | ActionErrorAlertProps;

/** The alert's one button, which does what its label says. */
function ForwardButton({ label, onClick }: ErrorAlertAction): ReactElement {
  return (
    <Button size="xs" variant="outline" onClick={onClick}>
      {label}
    </Button>
  );
}

/** A destructive Alert describing `error`, announced at once to a screen reader and named by its title.
 *
 * @use For a query's or an API's error on the page, with a retry, or for a form's refusal above its button, with the
 * page's own action where it has one. A failed mutation raises a toast through toastError instead, and QueryState
 * shows every state of a query.
 * @see describeError, toastError, QueryState, ApiError, isApiError, httpStatus, Alert
 *
 * @example
 * ```tsx
 * import { ApiError, ErrorAlert } from "@basis/ui";
 *
 * const changed = new ApiError(
 *   409,
 *   {
 *     detail: "Version 3 is not the trade's latest: it is at version 4.",
 *     title: "The trade has changed",
 *     type: "stale-trade",
 *   },
 *   "The trade has changed",
 * );
 *
 * <>
 *   <ErrorAlert error={new Error("The positions could not be loaded.")} onRetry={() => undefined} />
 *   <ErrorAlert
 *     error={changed}
 *     action={{ label: "Load the latest version", onClick: () => undefined }}
 *   />
 * </>;
 * ```
 */
function ErrorAlert({ error, onRetry, action, className }: ErrorAlertProps): ReactElement | null {
  if (error === null || error === undefined) {
    return null;
  }
  const { title, detail, fields, reference } = describeError(error);
  const lines = [...new Set(fields.map((field) => fieldLine(field)))];
  const forward =
    action ?? (onRetry === undefined ? undefined : { label: "Try again", onClick: onRetry });
  return (
    <Alert variant="destructive" className={className}>
      <OctagonXIcon />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        {detail === undefined ? null : <p>{detail}</p>}
        {lines.length === 0 ? null : (
          <ul className="list-disc pl-4 not-last:mb-4">
            {lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        )}
        {reference === undefined ? null : (
          <p>
            Reference <span className="font-mono text-xs">{reference}</span>
          </p>
        )}
      </AlertDescription>
      {forward === undefined ? null : (
        <AlertAction>
          <ForwardButton {...forward} />
        </AlertAction>
      )}
    </Alert>
  );
}

export { ErrorAlert };
export type { ErrorAlertAction, ErrorAlertProps };
