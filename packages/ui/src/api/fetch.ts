/* The one place an app's generated client calls `fetch`. orval's generated hooks call `apiFetch` as their mutator;
 * it attaches the signed-in user's JWT, keeps every request on the page's origin under `/api`, parses each response by
 * the Zod schema orval passes, reads Arrow as bytes, and turns every failure into an `ApiError` holding problem details. */

import type { ZodType } from "zod";

import { ApiError } from "./api-error.ts";
import type { AnyProblem } from "./api-error.ts";
import { httpStatus } from "./http-status.ts";
import { overNetwork } from "./network-error.ts";
import { problemSchema, validationProblemSchema } from "./problem.ts";

/** The ingress routes `/api` to the API and the rest to the UI, so the browser makes no cross-origin calls. */
const apiPrefix = "/api";

/** The media type basis's contract returns datasets in. */
const arrowStream = "application/vnd.apache.arrow.stream";

/** Supplies the signed-in user's JWT, or `null` for an anonymous user. The sign-in adapter provides it. */
type TokenSource = () => Promise<string | null>;

/** Drops a token an API answered `invalid-token` to and gets a new one, resolving `true` when the request is worth
 * sending once more. The sign-in adapter's `renew` provides it. */
type TokenRenewal = (refused: string) => Promise<boolean>;

/** Where `apiFetch` gets the user's token, and how it renews one an API refused. Until the app shell sets them, every
 * request is anonymous. */
let tokenSource: TokenSource | null = null;
let tokenRenewal: TokenRenewal | null = null;

/** Sets where `apiFetch` gets the user's token, and how it renews one an API answered `invalid-token` to, sending the
 * request once more. The app shell calls it while it is mounted; the returned function puts back the source before,
 * so a request sent once the shell is gone carries no token of a user it no longer holds. */
function setTokenSource(source: TokenSource, renew?: TokenRenewal): () => void {
  const before = { renewal: tokenRenewal, source: tokenSource };
  tokenSource = source;
  tokenRenewal = renew ?? null;
  return () => {
    if (tokenSource === source) {
      tokenSource = before.source;
      tokenRenewal = before.renewal;
    }
  };
}

/** Runs a request outside TanStack Query, named by its URL: once, until the app shell sets its own, which retries,
 * reports and answers its failure as a query's (src/shell/outside-queries.ts). `signal` is the request's own, whose
 * abort ends a wait between tries at once. */
type RequestRunner = <TResult>(
  request: () => Promise<TResult>,
  name: string,
  signal?: AbortSignal | null,
) => Promise<TResult>;

async function runOnce<TResult>(request: () => Promise<TResult>): Promise<TResult> {
  return request();
}

/** How a request outside TanStack Query runs. */
let requestRunner: RequestRunner = runOnce;

/** Sets how a request outside TanStack Query, such as `arrowResponse`'s, runs. The app shell calls it while it is
 * mounted; the returned function puts back the one before. */
function setRequestRunner(runner: RequestRunner): () => void {
  const before = requestRunner;
  requestRunner = runner;
  return () => {
    requestRunner = before;
  };
}

/** A request as orval passes it: `RequestInit`, plus the response's Zod schema and an optional `Idempotency-Key`
 * header for non-idempotent writes (when the API supports IETF Idempotency-Key deduplication). */
interface ApiRequestInit<TData = unknown> extends RequestInit {
  readonly schema?: ZodType<TData>;
  /** Optional `Idempotency-Key` header value (e.g. `crypto.randomUUID()`) attached to this request. */
  readonly idempotencyKey?: string | undefined;
}

/** A response as orval's hooks return it. */
interface ApiResponse<TData> {
  readonly data: TData;
  readonly status: number;
  readonly headers: Headers;
}

/** What sends a request: the page's `fetch`, or another that answers as it does. */
type Sender = (url: string, init: RequestInit) => Promise<Response>;

/** A request whose response streams, and what sends it, the page's `fetch` by default. */
interface StreamedInit extends RequestInit {
  readonly fetch?: Sender;
}

async function pageFetch(url: string, init: RequestInit): Promise<Response> {
  return fetch(url, init);
}

/** Sends a request under `/api` by `sender`, whose own failure is thrown as a `NetworkError`. */
async function send(url: string, init: RequestInit, sender: Sender): Promise<Response> {
  return overNetwork(async () => sender(`${apiPrefix}${url}`, init));
}

/** A response's body as text, a connection lost while it arrives thrown as a `NetworkError`. */
async function textOf(response: Response): Promise<string> {
  return overNetwork(async () => response.text());
}

/** The request's headers, with `token` and `idempotencyKey` when present. */
function headersWith(request: RequestInit, token: string | null, idempotencyKey?: string): Headers {
  const headers = new Headers(request.headers);
  if (token !== null) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  if (idempotencyKey !== undefined && idempotencyKey !== "" && !headers.has("Idempotency-Key")) {
    headers.set("Idempotency-Key", idempotencyKey);
  }
  return headers;
}

/** Whether `response` is an API's `invalid-token`: a 401 whose problem details say so. Read from a copy, so the body
 * stays for the failure it becomes. */
async function refusesToken(response: Response): Promise<boolean> {
  if (response.status !== httpStatus.unauthorized) {
    return false;
  }
  try {
    const body: unknown = await response.clone().json();
    return problemSchema.safeParse(body).data?.type === "invalid-token";
  } catch {
    return false;
  }
}

/** How a request is sent: its `Idempotency-Key`, if it has one, and by what. */
interface Sending {
  readonly idempotencyKey?: string | undefined;
  readonly sender?: Sender | undefined;
}

/** Sends the request with the user's token, and, when the API answers `invalid-token` and the adapter renews the
 * token, once more with the new one. */
async function sendSigned(
  url: string,
  request: RequestInit,
  { idempotencyKey, sender = pageFetch }: Sending = {},
): Promise<Response> {
  const token = tokenSource === null ? null : await tokenSource();
  const headers = headersWith(request, token, idempotencyKey);
  const response = await send(url, { ...request, headers }, sender);
  if (token === null || tokenRenewal === null || !(await refusesToken(response))) {
    return response;
  }
  if (!(await tokenRenewal(token))) {
    return response;
  }
  const renewed = tokenSource === null ? null : await tokenSource();
  const signed = { ...request, headers: headersWith(request, renewed, idempotencyKey) };
  return send(url, signed, sender);
}

/** The statuses that never carry a body, whatever the headers say. */
const noContentStatus = 204;
const resetContentStatus = 205;
const noContent = new Set([noContentStatus, resetContentStatus]);

/** JSON as the content type says, read from the text so that an empty body is none: FastAPI answers a 204 with
 * `content-type: application/json` and no body. A failure's body that is not the JSON it claims, such as an ingress's
 * error page or a body cut short, is kept as text, so that it still becomes an `ApiError` with its status; a success's
 * throws, since its data cannot be read. */
async function readJson(response: Response): Promise<unknown> {
  const text = await textOf(response);
  if (text.trim() === "") {
    return undefined;
  }
  try {
    const body: unknown = JSON.parse(text);
    return body;
  } catch (error) {
    if (response.ok) {
      throw error;
    }
    return text;
  }
}

/** Whether a requested `Accept` header asks for binary bytes (neither JSON nor text). */
function wantsBinary(accept: string | null): boolean {
  if (accept === null) {
    return false;
  }
  const media = accept.split(",", 1)[0]?.split(";", 1)[0]?.trim().toLowerCase() ?? "";
  return media !== "" && media !== "*/*" && !media.includes("json") && !media.startsWith("text/");
}

/** A response's body: none for a 204, a 205 or an empty body, whatever its content type; JSON first, since a failed
 * binary download still answers with problem details; Blob when the request asked for a binary media type or the
 * response is an Arrow stream; otherwise text. */
async function readBody(response: Response, expectBinary: boolean): Promise<unknown> {
  if (noContent.has(response.status)) {
    return undefined;
  }
  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("json")) {
    return readJson(response);
  }
  if (expectBinary || contentType.startsWith(arrowStream)) {
    return overNetwork(async () => response.blob());
  }
  const text = await textOf(response);
  return text === "" ? undefined : text;
}

/** A 422 names its fields, and is still problem details when it does not. Anything that is not problem details, such
 * as a proxy's HTML error page, becomes one with no title, so that the status's own words show: over HTTP/2 there is no
 * status text to borrow. */
function toProblem(response: Response, body: unknown): AnyProblem {
  if (response.status === httpStatus.unprocessableContent) {
    const validation = validationProblemSchema.safeParse(body);
    if (validation.success) {
      return validation.data;
    }
  }
  const parsed = problemSchema.safeParse(body);
  if (parsed.success) {
    return parsed.data;
  }
  return { status: response.status, type: "about:blank" };
}

/** The `ApiError` a failed response's body becomes. */
function failure(response: Response, body: unknown): ApiError {
  const problem = toProblem(response, body);
  return new ApiError(
    response.status,
    problem,
    problem.title ?? `Request failed with status ${String(response.status)}`,
  );
}

/** Calls the API at `url`, under `/api` with the user's token, and gives its response, or throws an `ApiError`. Its
 * data is what `schema` parses it to, and without one it is unknown. The generated client's hooks call it for a page
 * (mutator.ts); a page calls it for what no operation of the API's document covers. */
async function apiFetch<TData>(
  url: string,
  init: ApiRequestInit<TData> & { readonly schema: ZodType<TData> },
): Promise<ApiResponse<TData>>;
async function apiFetch(url: string, init?: ApiRequestInit): Promise<ApiResponse<unknown>>;
async function apiFetch(url: string, init: ApiRequestInit = {}): Promise<ApiResponse<unknown>> {
  const { idempotencyKey, schema, ...request } = init;
  const response = await sendSigned(url, request, { idempotencyKey });
  const body = await readBody(response, wantsBinary(new Headers(request.headers).get("accept")));
  if (!response.ok) {
    throw failure(response, body);
  }
  const data = schema === undefined ? body : schema.parse(body);
  return { data, headers: response.headers, status: response.status };
}

/** A response that answers `accept`, its body left for the caller to read as it arrives. It carries the user's token
 * and throws a failure as an `ApiError`, as the generated call does, and goes through the shell as a query does: a
 * failure that may pass is asked again, and the last is reported to telemetry and its sign-in problem answered. */
async function streamedResponse(
  url: string,
  accept: string,
  { fetch: sender, ...init }: StreamedInit,
): Promise<Response> {
  return requestRunner(
    async () => {
      const headers = new Headers(init.headers);
      headers.set("Accept", accept);
      const response = await sendSigned(url, { ...init, headers }, { sender });
      if (!response.ok) {
        throw failure(response, await readBody(response, false));
      }
      return response;
    },
    url,
    init.signal,
  );
}

/** A dataset route's response, its Arrow body unread, for `@basis/ui/analytics`'s `useDataset` to stream batch by
 * batch: `useDataset("trades", async (load) => arrowResponse(getTradesUrl(), load))`, with the URL from the generated
 * client. `load` holds the signal that aborts the request once no component waits for it, and the `fetch` that sends it
 * from the engine's worker, so that the page's own thread reads none of the data. It asks for Arrow under `/api` with the user's token, as the generated call does, whose `Blob` has arrived whole before the engine sees
 * a byte; a failure throws the same `ApiError`. Inside `BasisApp` it goes through the shell as a query does: a failure
 * that may pass is asked again, and the last is reported to telemetry and its sign-in problem answered. */
async function arrowResponse(url: string, init: StreamedInit = {}): Promise<Response> {
  return streamedResponse(url, arrowStream, init);
}

export {
  apiFetch,
  apiPrefix,
  arrowResponse,
  arrowStream,
  setRequestRunner,
  setTokenSource,
  streamedResponse,
};
export type { ApiRequestInit, ApiResponse, RequestRunner, StreamedInit, TokenRenewal, TokenSource };

export { ApiError, isApiError } from "./api-error.ts";
export type { AnyProblem, ErrorType } from "./api-error.ts";
