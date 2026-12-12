/* Deferred fixture entries: request metadata held in `vp dev`'s startup module while each matched fixture's full JSON
 * record is read on demand through `bodyFiles` and cached in memory. */

import type { RequestHandler } from "msw";

import { bodyFilesPath } from "./answered-by.ts";
import type { FixtureRecord, FixtureRequest, FixtureSource, LoadedFixture } from "./record.ts";
import { fixtureRecordSchema } from "./record.ts";

/** Reads a body file, by its path from the app's root, aborting when `signal` aborts. */
type BodyFiles = (file: string, signal?: AbortSignal) => Promise<Response>;

/** Reads body files from where fixture mode serves them, `bodyFilesPath` under the app's `base`, as `/`. */
function servedBodyFiles(base: string): BodyFiles {
  return async (file, signal) => {
    const encoded = file
      .split("/")
      .map((part) => encodeURIComponent(part))
      .join("/");
    // oxlint-disable-next-line basis/no-fetch -- fixture mode reads its own files from beside the page, no API.
    return fetch(
      `${base}${bodyFilesPath}${encoded}`,
      signal === undefined ? undefined : { signal },
    );
  };
}

/** orval's generated handlers, either already loaded or loaded on first fallback when no fixture answers. */
type GeneratedHandlers = readonly RequestHandler[] | (() => Promise<readonly RequestHandler[]>);

/** A fixture held in memory by its request metadata alone; its full JSON record is read on demand from `bodyFiles` when
 * matched, keeping large fixture folders out of `vp dev`'s startup module. */
interface DeferredFixture {
  readonly source: FixtureSource;
  readonly file: string;
  readonly request: Pick<FixtureRequest, "body_match" | "method" | "path" | "query">;
}

/** A fixture held either in full (`LoadedFixture`) or by its request metadata alone (`DeferredFixture`). */
type FixtureEntry = DeferredFixture | LoadedFixture;

/** Strips a validated fixture down to its request matching metadata so `vp dev` loads fixture bodies on demand. */
function toDeferredFixture({ file, record, source }: LoadedFixture): DeferredFixture {
  const { body_match, method, path: routePath, query } = record.request;
  return {
    file,
    request: {
      method,
      path: routePath,
      ...(query === undefined ? {} : { query }),
      ...(body_match === undefined ? {} : { body_match }),
    },
    source,
  };
}

/** Memoizes a lazy loader for orval's generated handlers so `client.msw.ts` imports at most once on fallback. */
function generatedLoader(generated: GeneratedHandlers): () => Promise<readonly RequestHandler[]> {
  if (typeof generated !== "function") {
    return async () => Promise.resolve(generated);
  }
  let pending: Promise<readonly RequestHandler[]> | undefined = undefined;
  return async () => {
    pending ??= generated();
    return pending;
  };
}

/** The request metadata of `entry`, whether held in full or deferred. */
function requestOf(entry: FixtureEntry): DeferredFixture["request"] {
  return "record" in entry ? entry.record.request : entry.request;
}

/** Reads a deferred fixture's JSON record from `bodyFiles`, returning either the parsed record or a failure reason. */
async function readDeferredRecord(
  file: string,
  bodyFiles: (file: string) => Promise<Response>,
): Promise<{ readonly record: FixtureRecord } | { readonly problem: string }> {
  const read = await bodyFiles(file).catch((error: unknown) => error);
  if (!(read instanceof Response) || !read.ok) {
    const reason = read instanceof Response ? `answered ${String(read.status)}` : String(read);
    return {
      problem: `${file} could not be read (${reason}): check that the fixture file still exists on disk.`,
    };
  }
  const parsed = fixtureRecordSchema.safeParse(await read.json().catch(() => null));
  if (!parsed.success) {
    return { problem: `${file} could not be parsed as a fixture record.` };
  }
  return { record: parsed.data };
}

/** Resolves `entry` into a `LoadedFixture`, reading and caching a deferred fixture's JSON record on first match. */
async function resolveFixtureEntry(
  entry: FixtureEntry,
  bodyFiles: (file: string) => Promise<Response>,
  cache: Map<string, FixtureRecord>,
): Promise<{ readonly fixture: LoadedFixture } | { readonly problem: string }> {
  if ("record" in entry) {
    return { fixture: entry };
  }
  const cached = cache.get(entry.file);
  if (cached !== undefined) {
    return { fixture: { file: entry.file, record: cached, source: entry.source } };
  }
  const loaded = await readDeferredRecord(entry.file, bodyFiles);
  if ("problem" in loaded) {
    return loaded;
  }
  cache.set(entry.file, loaded.record);
  return { fixture: { file: entry.file, record: loaded.record, source: entry.source } };
}

/** A request's JSON body, or `undefined` when it has none or holds no JSON. Read from a clone so the request's own body
 * stays unread for whatever answers it. */
async function jsonBodyOf(request: Request): Promise<unknown> {
  const text = await request
    .clone()
    .text()
    .catch(() => "");
  if (text === "") {
    return undefined;
  }
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed;
  } catch {
    return undefined;
  }
}

/** The bytes of a base64 body, as RFC 4648 writes them. */
function bytesOf(base64: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(base64), (character) => character.codePointAt(0) ?? 0);
}

/** A path as a URL holds it, percent-encoded the way the browser encodes a request's. */
function normalPath(path: string): string {
  return new URL(path, "http://fixture.invalid").pathname;
}

/** Whether `query` holds exactly `expected`'s keys, each with its values in the same order. */
function sameQuery(
  expected: Readonly<Record<string, readonly string[]>>,
  query: URLSearchParams,
): boolean {
  const keys = Object.keys(expected);
  if (new Set(query.keys()).size !== keys.length) {
    return false;
  }
  return keys.every((key) => {
    const values = query.getAll(key);
    const wanted = expected[key] ?? [];
    return (
      values.length === wanted.length && values.every((value, index) => value === wanted[index])
    );
  });
}

export {
  bytesOf,
  generatedLoader,
  jsonBodyOf,
  normalPath,
  requestOf,
  resolveFixtureEntry,
  sameQuery,
  servedBodyFiles,
  toDeferredFixture,
};
export type { BodyFiles, DeferredFixture, FixtureEntry, GeneratedHandlers };
