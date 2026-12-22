/* The protocol between the page and the engine's worker, besides the engine's own protobuf messages that ride inside
 * it. The page sends `ToWorker` messages and the worker answers with `FromWorker` ones; `worker.ts` is the other end.
 *
 * - `load` carries Arrow IPC stream bytes the app holds, such as its API's response, or says that a response's body
 *   follows as it arrives: `load-bytes` then carries each piece of it, and `load-end` says the body has ended, or why it
 *   failed on its way. Every buffer moves to the worker in the message's transfer list, so the bytes are never copied
 *   between threads, and `load-read` moves a body's buffers back once the engine has read them, as `body-buffers.ts`
 *   says. The worker answers `progress` as the load reads its rows, and `loaded` with the rows once it is done.
 * - `fetch` has the worker send a request itself, so that a large body never crosses the page's thread. It answers
 *   `fetched`: a response that succeeded keeps its body in the worker, for the `load` that names it, and one that did
 *   not comes back whole, for the page to read why; or `unsent`, when no response came. `fetch-cancel` ends it, and a
 *   load still reading it, and forgets a body no load took.
 * - `export` asks for a view's CSV, which comes back as `chunk`s and
 *   then `exported`, so the whole file is never held in the worker.
 * - `message` carries one encoded protocol message each way; the worker's replies come back as `reply`, in order.
 * - `unload` drops a dataset the page no longer shows, after any load before it, and the worker answers `unloaded`
 *   with its WebAssembly memory, which never shrinks, and about how much of it the tables still held take, so the page
 *   can tell when to start a fresh worker to give memory back.
 * - `failed` answers a load or an export the engine refused, with the reason.
 * - `trapped` says the engine hit a WebAssembly trap, such as running out of memory, which leaves it unusable; the
 *   worker answers nothing more, and the page ends it and starts another.
 * - `fatal` says the worker cannot go on at all, such as when the engine did not start. */

import type { Spent } from "./body-buffers.ts";

/** An export's file format. */
type ExportFormat = "csv";

/** One encoded protocol message for the engine. */
interface ProtocolMessage {
  readonly kind: "message";
  readonly bytes: Uint8Array;
}

/** Arrow IPC stream bytes to load as a dataset: whole, the buffer moved to the worker with the message, or null when a
 * response's body follows in `load-bytes` as it arrives, or is the worker's own, which `fetched` names. */
interface LoadRequest {
  readonly kind: "load";
  readonly id: number;
  readonly dataset: string;
  readonly bytes: ArrayBuffer | null;
  /** The `fetch` whose response the worker kept, when that is the body to load. */
  readonly fetched: number | null;
  /** The most bytes a body the worker kept may have. */
  readonly maxBytes: number;
  /** The body's length, when it streams and the response said it, from which the rows are estimated. */
  readonly expectedBytes: number | null;
  readonly primaryKey: string | null;
  readonly nowMicros: number;
  /** When the source was read, if the app says so outside the stream; null reads it from the stream. */
  readonly sourceAsOfMicros: number | null;
  readonly maxRows: number;
}

/** The next piece of a load's body, alone in a buffer that moves to the worker with the message. */
interface LoadBytes {
  readonly kind: "load-bytes";
  readonly id: number;
  readonly bytes: Uint8Array<ArrayBuffer>;
}

/** A load's body has ended, or failed on its way to the page, as `error` says; the worker then gives the load up and
 * answers `failed` with the reason. */
interface LoadEnd {
  readonly kind: "load-end";
  readonly id: number;
  readonly error: string | null;
}

const cacheModes = [
  "default",
  "force-cache",
  "no-cache",
  "no-store",
  "only-if-cached",
  "reload",
] as const;
const credentialModes = ["include", "omit", "same-origin"] as const;
const requestModes = ["cors", "no-cors", "same-origin"] as const;
const redirectModes = ["error", "follow", "manual"] as const;

/** A request for the worker to send, as the page's own `Request` read it: its address whole, its body in memory. */
interface FetchRequest {
  readonly kind: "fetch";
  readonly id: number;
  readonly url: string;
  readonly method: string;
  readonly headers: [string, string][];
  readonly body: ArrayBuffer | null;
  readonly cache: (typeof cacheModes)[number];
  readonly credentials: (typeof credentialModes)[number];
  readonly mode: (typeof requestModes)[number];
  readonly redirect: (typeof redirectModes)[number];
  readonly integrity: string;
}

/** The end of a request the worker sent, which nothing waits for any more. */
interface FetchCancel {
  readonly kind: "fetch-cancel";
  readonly id: number;
}

/** What answered a request the worker sent. */
interface FetchedReply {
  readonly kind: "fetched";
  readonly id: number;
  readonly status: number;
  readonly statusText: string;
  /** The address that answered, after any redirects. */
  readonly url: string;
  readonly redirected: boolean;
  readonly headers: [string, string][];
  /** The body's length, as `contentLength` reads it from the response. */
  readonly length: number | null;
  /** The whole body, of a response that did not succeed or that has none; null when the worker keeps it to load. */
  readonly body: ArrayBuffer | null;
}

/** Where a load stands, as the worker reports it while the load reads its rows. */
interface LoadProgressReply {
  readonly kind: "progress";
  readonly id: number;
  readonly rows: number;
  readonly expectedRows: number | null;
  readonly estimated: boolean;
  readonly shown: boolean;
}

/** The buffers of a load's body that the engine has read past, moved back to the page to read more of the body into. */
interface LoadReadReply extends Spent {
  readonly kind: "load-read";
  readonly id: number;
}

/** A view to export, as its layout, which names the dataset. */
interface ExportRequest {
  readonly kind: "export";
  readonly id: number;
  readonly format: ExportFormat;
  readonly layout: string;
  readonly loadVersion: number | null;
}

/** A dataset to drop. */
interface UnloadRequest {
  readonly kind: "unload";
  readonly id: number;
  readonly dataset: string;
}

/** What the worker's memory holds once a dataset is dropped. */
interface UnloadedReply {
  readonly kind: "unloaded";
  readonly id: number;
  /** The WebAssembly memory's size, its high-water mark. */
  readonly memoryBytes: number;
  /** About how many bytes the tables still held take, with what the views open on them hold besides. */
  readonly heldBytes: number;
}

/** A message the page sends the worker. */
type ToWorker =
  | ProtocolMessage
  | LoadRequest
  | LoadBytes
  | LoadEnd
  | FetchRequest
  | FetchCancel
  | ExportRequest
  | UnloadRequest;

/** A message the worker sends the page. */
type FromWorker =
  | { readonly kind: "reply"; readonly bytes: Uint8Array }
  | LoadProgressReply
  | LoadReadReply
  | FetchedReply
  | { readonly kind: "unsent"; readonly id: number; readonly message: string }
  | { readonly kind: "loaded"; readonly id: number; readonly rows: number }
  | { readonly kind: "chunk"; readonly id: number; readonly bytes: Uint8Array }
  | { readonly kind: "exported"; readonly id: number; readonly bytes: Uint8Array | null }
  | UnloadedReply
  | { readonly kind: "failed"; readonly id: number; readonly message: string }
  | { readonly kind: "trapped"; readonly message: string }
  | { readonly kind: "fatal"; readonly message: string };

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isCount(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isNullable<TValue>(
  value: unknown,
  check: (of: unknown) => of is TValue,
): value is TValue | null {
  return value === null || check(value);
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function isNumber(value: unknown): value is number {
  return typeof value === "number";
}

function isBuffer(value: unknown): value is ArrayBuffer {
  return value instanceof ArrayBuffer;
}

function parseLoad(data: Readonly<Record<string, unknown>>): LoadRequest | null {
  const { id, dataset, bytes, fetched, expectedBytes, maxBytes, maxRows } = data;
  const { primaryKey, nowMicros, sourceAsOfMicros } = data;
  const named = isCount(id) && isString(dataset);
  const given = isNullable(bytes, isBuffer) && isNullable(fetched, isCount);
  const sized = isNullable(expectedBytes, isCount) && isCount(maxBytes) && isCount(maxRows);
  const keyed = isNullable(primaryKey, isString);
  const stamped = isNumber(nowMicros) && isNullable(sourceAsOfMicros, isNumber);
  if (!named || !given || !sized || !keyed || !stamped) {
    return null;
  }
  return {
    bytes,
    dataset,
    expectedBytes,
    fetched,
    id,
    kind: "load",
    maxBytes,
    maxRows,
    nowMicros,
    primaryKey,
    sourceAsOfMicros,
  };
}

/** Whether `value` is bytes in an ArrayBuffer, as every message's are: no buffer here is shared. */
function isBytes(value: unknown): value is Uint8Array<ArrayBuffer> {
  return value instanceof Uint8Array && value.buffer instanceof ArrayBuffer;
}

function parseLoadBytes(data: Readonly<Record<string, unknown>>): LoadBytes | null {
  const { id, bytes } = data;
  return isCount(id) && isBytes(bytes) ? { bytes, id, kind: "load-bytes" } : null;
}

function parseLoadEnd(data: Readonly<Record<string, unknown>>): LoadEnd | null {
  const { id, error } = data;
  return isCount(id) && isNullable(error, isString) ? { error, id, kind: "load-end" } : null;
}

/** Whether `value` is a header's name and its value. */
function isHeader(value: unknown): value is [string, string] {
  return Array.isArray(value) && value.length === 2 && value.every(isString);
}

/** Whether `value` is one of `choices`. */
function isOneOf<TChoice>(value: unknown, choices: readonly TChoice[]): value is TChoice {
  return choices.some((choice) => choice === value);
}

function parseFetch(data: Readonly<Record<string, unknown>>): FetchRequest | null {
  const { id, url, method, headers, body, cache, credentials, mode, redirect, integrity } = data;
  const named = isCount(id) && isString(url) && isString(method);
  const filled = Array.isArray(headers) && headers.every(isHeader) && isNullable(body, isBuffer);
  const sent = isOneOf(cache, cacheModes) && isOneOf(credentials, credentialModes);
  const followed = isOneOf(mode, requestModes) && isOneOf(redirect, redirectModes);
  if (!named || !filled || !sent || !followed || !isString(integrity)) {
    return null;
  }
  return {
    body,
    cache,
    credentials,
    headers,
    id,
    integrity,
    kind: "fetch",
    method,
    mode,
    redirect,
    url,
  };
}

function parseFetchCancel(data: Readonly<Record<string, unknown>>): FetchCancel | null {
  const { id } = data;
  return isCount(id) ? { id, kind: "fetch-cancel" } : null;
}

function parseExport(data: Readonly<Record<string, unknown>>): ExportRequest | null {
  const { id, format, layout, loadVersion } = data;
  if (!isCount(id) || format !== "csv" || !isString(layout) || !isNullable(loadVersion, isCount)) {
    return null;
  }
  return { format, id, kind: "export", layout, loadVersion };
}

function parseMessage(data: Readonly<Record<string, unknown>>): ProtocolMessage | null {
  const { bytes } = data;
  return bytes instanceof Uint8Array ? { bytes, kind: "message" } : null;
}

function parseUnload(data: Readonly<Record<string, unknown>>): UnloadRequest | null {
  const { id, dataset } = data;
  return isCount(id) && isString(dataset) ? { dataset, id, kind: "unload" } : null;
}

/** How each kind of message the page sends is read. */
const parsers: Readonly<
  Record<ToWorker["kind"], (data: Readonly<Record<string, unknown>>) => ToWorker | null>
> = {
  export: parseExport,
  fetch: parseFetch,
  "fetch-cancel": parseFetchCancel,
  load: parseLoad,
  "load-bytes": parseLoadBytes,
  "load-end": parseLoadEnd,
  message: parseMessage,
  unload: parseUnload,
};

/** Whether `kind` names a message the page sends: one of the parsers' own keys, not an object's inherited one. */
function isKind(kind: unknown): kind is ToWorker["kind"] {
  return typeof kind === "string" && Object.hasOwn(parsers, kind);
}

/** Reads a message the page sent, or null if it is not one the worker knows. The worker checks it by hand, so that
 * its bundle carries no schema library; its kind finds its parser directly, as each message of a load comes. */
function parseToWorker(data: unknown): ToWorker | null {
  if (!isRecord(data)) {
    return null;
  }
  const { kind } = data;
  return isKind(kind) ? parsers[kind](data) : null;
}

export { parseToWorker };
export type {
  ExportFormat,
  ExportRequest,
  FetchedReply,
  FetchRequest,
  FromWorker,
  LoadBytes,
  LoadEnd,
  LoadProgressReply,
  LoadReadReply,
  LoadRequest,
  ProtocolMessage,
  ToWorker,
  UnloadRequest,
  UnloadedReply,
};
