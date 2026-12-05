/* ApiError, the error the client throws when the API answers with a status that says no, and isApiError, which
 * narrows an unknown error to one. They live apart from the fetch that throws them (fetch.ts), which exports them. */

import type { HttpStatus } from "./http-status.ts";
import type { Problem, ValidationProblem } from "./problem.ts";

/** Any problem details an API answers with: a 422's, with `errors`, or another's. */
type AnyProblem = Problem | ValidationProblem;

/** What a failed call throws, so TanStack Query's `error` holds the parsed problem details. A hook's `error`, and what
 * a `mutateAsync` rejects with, is typed `unknown` or `Error` until narrowed with `isApiError`; then `status` is the
 * HTTP status and `problem` the API's problem details. Show `problem.detail`, the API's own words, to the user, and
 * branch on `status` or `problem.type`.
 * @see isApiError, fieldErrors, ErrorAlert, NetworkError
 * @example
 * ```tsx
 * import { isApiError } from "@basis/ui";
 *
 * // The status an API answers a stale version with.
 * const conflict = 409;
 *
 * // What a refused save says to the user: the API's words for a 409, nothing for any other failure,
 * // which ErrorAlert shows as it is.
 * export function refusal(error: unknown): string | undefined {
 *   if (isApiError(error) && error.status === conflict) {
 *     return error.problem.detail ?? error.problem.title;
 *   }
 *   return undefined;
 * }
 * ``` */
class ApiError<TProblem = AnyProblem> extends Error {
  /** The HTTP status the API answered with, such as 404, 409 or 422. */
  public readonly status: number;
  /** The API's problem details: `type`, `title`, `status`, `detail` and `instance`, and for a 422 `errors`, each field
   * at fault; an operation's own problem type may add members. Print the shape with vp run docs Problem. */
  public readonly problem: TProblem;

  /** The client makes it from a failed response, so a test answers a request with a status and problem details
   * through `mockApi` rather than making one. A test of code that reads an error makes one, as
   * `new ApiError(409, { type: "stale-version", detail: "The trade has changed." }, "Conflict")`. */
  public constructor(status: number, problem: TProblem, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.problem = problem;
  }
}

/** What a generated hook's `error` is: whatever `apiFetch` throws. orval names the operation's declared problems, but
 * any status may answer, a 502 from an ingress as well as the 422 an operation declares, and a request may never reach
 * the API, so the error is an `ApiError` of the declared problems or of any other, or another `Error`: a
 * `NetworkError`, or the `ZodError` of a response its schema refused. Narrow it with `isApiError` before reading its
 * problem, and read a 422's fields with `fieldErrors`, which reads any problem. */
type ErrorType<TProblem> = ApiError<TProblem | AnyProblem> | Error;

/** Whether `error` is the `ApiError` a generated hook fails with, holding the API's status and problem details, and,
 * given `status`, one of that status, named from `httpStatus`: `isApiError(error, httpStatus.conflict)` for a 409.
 * `isApiError(error)`, without one, is any `ApiError`.
 *
 * @use To tell a refusal apart before reading `error.problem` or answering it, such as a 409 that offers the latest
 * version through ErrorAlert's `action`. To show any error, pass it to ErrorAlert, which reads it itself.
 * @see httpStatus, ApiError, ErrorAlert, describeError, fieldErrors */
function isApiError<TStatus extends HttpStatus>(
  error: unknown,
  status: TStatus,
): error is ApiError & { readonly status: TStatus };
function isApiError(error: unknown): error is ApiError;
function isApiError(error: unknown, status?: HttpStatus): boolean {
  return error instanceof ApiError && (status === undefined || error.status === status);
}

export { ApiError, isApiError };
export type { AnyProblem, ErrorType };
