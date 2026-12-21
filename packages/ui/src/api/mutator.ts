/* `@basis/ui/mutator`: the module an app's generated client imports `apiFetch` and `ErrorType` from. It ships as
 * TypeScript, not built, because orval reads it while it generates: it looks for `export type ErrorType` in the file's
 * text, to type each hook's error, and parses `apiFetch`'s declaration for its two parameters, to pass each call's
 * request options. It delegates to `@basis/ui`'s own `apiFetch`, so the generated client and the app shell share one
 * token source and one `ApiError` class. */

import { apiFetch as sharedFetch } from "@basis/ui";
import type { ApiRequestInit, ErrorType as SharedErrorType } from "@basis/ui";

/** The mutator orval's generated client calls for every operation: `@basis/ui`'s `apiFetch`. orval names the response's
 * type and passes the Zod schema that makes the data that type, except for a binary body, which has none. */
async function apiFetch<TResponse>(url: string, init?: ApiRequestInit): Promise<TResponse> {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the generated client names the type with its schema.
  return (await sharedFetch(url, init)) as TResponse;
}

/** What a generated hook's error is: whatever `apiFetch` throws, an `ApiError` of any status or another `Error`, so a
 * page narrows it with `isApiError` before it reads the problem. */
export type ErrorType<TProblem> = SharedErrorType<TProblem>;

export { apiFetch };
