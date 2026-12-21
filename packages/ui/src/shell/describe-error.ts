/* What the app shell tells the user about an error: the words `ErrorAlert` and `toastError` show, read from the
 * problem details a basis API answers (RFC 9457, as basis's contract promises every error is), or from the kind of
 * failure when the API answered nothing the client could read. */

import { isApiError } from "#api/fetch.ts";
import { isNetworkError } from "#api/network-error.ts";
import { fieldErrors } from "#api/problem.ts";

import { SessionEndedError } from "./session-ended.ts";

/** One field's error, by the field's name as TanStack Form gives it, such as `legs[0].price`; `""` is the whole
 * request. */
interface FieldProblem {
  readonly field: string;
  readonly detail: string;
}

/** An error, in the user's words. */
interface ErrorDescription {
  /** What went wrong, the same words every time for the same kind of problem. */
  readonly title: string;
  /** What happened this time, when the API said. */
  readonly detail?: string;
  /** Each field a 422 named, in its order. */
  readonly fields: readonly FieldProblem[];
  /** The request's id, which the API's logs carry, for the user to quote to support. */
  readonly reference?: string;
}

/** Options for `describeError`: whether the failure interrupted a mutation, and optional human labels for 422 field
 * names. */
interface DescribeErrorOptions {
  /** `"mutation"` warns that a dropped connection may already have reached the server. */
  readonly context?: "query" | "mutation" | undefined;
  /** Human-readable labels for 422 field names, such as `{ settle_date: "Settlement date" }`. */
  readonly fieldLabels?: Readonly<Record<string, string>> | undefined;
}

const badRequest = 400;
const unauthorized = 401;
const forbidden = 403;
const notFound = 404;
const conflict = 409;
const tooManyRequests = 429;
const requestHeaderFieldsTooLarge = 431;
const internalServerError = 500;
const badGateway = 502;
const serviceUnavailable = 503;
const gatewayTimeout = 504;

/** Titles for a problem that has none, by its status. */
const titlesByStatus = new Map([
  [badRequest, "The request could not be accepted"],
  [unauthorized, "Sign in to see this"],
  [forbidden, "You do not have access to this"],
  [notFound, "Not found"],
  [conflict, "This record was changed by someone else"],
  [tooManyRequests, "Too many requests"],
  [requestHeaderFieldsTooLarge, "The request headers are too large"],
  [internalServerError, "The server hit an error"],
  [badGateway, "The service is temporarily unavailable"],
  [serviceUnavailable, "The service is temporarily unavailable"],
  [gatewayTimeout, "The request timed out"],
]);

/** Fallback recovery guidance for statuses whose proxy or ingress response carries no problem detail. */
const detailsByStatus = new Map([
  [conflict, "Load the latest version before saving your changes."],
  [tooManyRequests, "Wait a moment, then try again."],
  [
    requestHeaderFieldsTooLarge,
    "Your sign-in token or cookies may be too large for the server. Contact support so the token endpoint maps directory groups to application roles instead of sending every group.",
  ],
  [internalServerError, "Try again, and tell support if it keeps happening."],
  [badGateway, "Wait a moment, then try again."],
  [serviceUnavailable, "Wait a moment, then try again."],
  [gatewayTimeout, "Check whether the request completed, then try again."],
]);

function titleForStatus(status: number): string {
  return titlesByStatus.get(status) ?? `The request failed with status ${String(status)}`;
}

/** The words for an `ApiError`: problem details when the API answered them, otherwise the status's own words. */
function describeApiError(
  error: { readonly status: number; readonly problem: ReturnType<typeof Object> },
  fieldLabels?: Readonly<Record<string, string>>,
): ErrorDescription {
  if (!isApiError(error)) {
    return { fields: [], title: "Something went wrong" };
  }
  const { problem } = error;
  const fields = [...fieldErrors(problem)].flatMap(([field, details]) =>
    details.map((detail) => ({ detail, field: fieldLabels?.[field] ?? field })),
  );
  const reference = problem.instance?.replace(/^urn:uuid:/u, "");
  const fallbackDetail =
    problem.title === undefined ? detailsByStatus.get(error.status) : undefined;
  const detail = problem.detail ?? fallbackDetail;
  return {
    fields,
    title: problem.title ?? titleForStatus(error.status),
    ...(detail === undefined ? {} : { detail }),
    ...(reference === undefined ? {} : { reference }),
  };
}

/** The words for `error`: problem details when the API answered them, otherwise the kind of failure. */
function describeError(error: unknown, options?: DescribeErrorOptions): ErrorDescription {
  if (error instanceof SessionEndedError) {
    return {
      detail:
        error.message === ""
          ? "Sign in to Windows with an allowed account, then try again."
          : error.message,
      fields: [],
      title: "Could not sign in",
    };
  }
  if (isApiError(error)) {
    return describeApiError(error, options?.fieldLabels);
  }
  if (error instanceof Error && error.name === "ZodError") {
    return {
      detail:
        "The API may have changed since this page was built. Reload the page, and tell support if it happens again.",
      fields: [],
      title: "The response was not in the form this page expects",
    };
  }
  if (isNetworkError(error)) {
    return options?.context === "mutation"
      ? {
          detail: "Your change may have been sent. Check the latest data before trying again.",
          fields: [],
          title: "The connection dropped before a reply arrived",
        }
      : {
          detail: "Check the network connection, then try again.",
          fields: [],
          title: "The server could not be reached",
        };
  }
  return {
    fields: [],
    title: "Something went wrong",
    ...(error instanceof Error && error.message !== "" ? { detail: error.message } : {}),
  };
}

/** One line of a field error, naming its field unless it is the whole request's. */
function fieldLine({ field, detail }: FieldProblem): string {
  return field === "" ? detail : `${field}: ${detail}`;
}

export { describeError, fieldLine };
export type { DescribeErrorOptions, ErrorDescription, FieldProblem };
