/* One load of `useDataset`'s: what it is for, how it stands, and how it runs, reporting its progress and its outcome
 * while the effect that started it holds. */

import type { ParallaxClient } from "#engine/client.ts";
import { loadLimits } from "#engine/limits.ts";
import type { LoadOptions, LoadProgress } from "#engine/limits.ts";
import { checkBytes } from "#engine/stream.ts";

import { applyWhenCurrent, reportUncaught } from "./current.ts";
import { sharedLoad } from "./dataset-share.ts";

/** What a dataset's source is given each time it is called, which a source that calls `arrowResponse` passes on whole. */
interface SourceContext {
  /** Aborts once no component waits for the load, as when the source changes again or the component unmounts first. */
  readonly signal: AbortSignal;
  /**
   * Sends a request as the page's `fetch` does, but from the engine's worker, which then reads the response itself: the
   * page stays free to answer the user however large the data is. Return the response as it comes. It has its status and
   * its headers, and a failed one its body, but reading the body of one that succeeded throws, since the page never has
   * it. The request ends with the load.
   */
  readonly fetch: (input: string | URL, init?: RequestInit) => Promise<Response>;
}

/**
 * Where a dataset's Arrow IPC stream comes from: bytes the app holds, or a function that fetches them. A function that
 * returns the response itself, such as `({ fetch }) => fetch(url)`, streams it: the engine reads its body as it arrives,
 * and a first load's rows show batch by batch, the first long before the last has come. The page's own `fetch` streams
 * too, through the page. One that returns bytes, such as
 * `() => fetch(url).then((response) => response.arrayBuffer())`, shows them once they have all come. Bytes the app
 * holds are copied before they move to the engine, so the app's copy, such as a query cache's, stays readable; a
 * function's bytes or body move without a copy, so it returns fresh ones each call: bytes that already moved, or a
 * response whose body was already read, fail the load, saying so. After the engine restarts, the hook loads the source
 * again.
 */
type DatasetSource =
  | ArrayBuffer
  | ((context: SourceContext) => ArrayBuffer | Response | PromiseLike<ArrayBuffer | Response>);

/** Where a dataset's load stands. `idle` has no source yet. */
type DatasetStatus = "idle" | "loading" | "loaded" | "failed";

/** A load's state. */
interface LoadState {
  readonly status: DatasetStatus;
  /** The rows the table holds, once loaded. */
  readonly rows: number | null;
  /** Why the load failed, as the engine or the source said. */
  readonly error: string | null;
  /** Why the latest reload failed, while the rows loaded before it stay shown and the dataset `loaded`: `reload` asks
   * again. Null when no reload has failed since the last that succeeded, and while one is under way. */
  readonly refreshError: string | null;
  /** When that reload failed, in microseconds since the epoch. */
  readonly refreshFailedAtMicros: number | null;
  /** Where a load under way stands, once the engine has read rows of it: the rows read of the rows expected, and
   * whether they show yet. Null when no load is under way, or before its first rows. */
  readonly progress: LoadProgress | null;
}

/** What one load is for: when any of it changes, the dataset loads again. */
interface LoadRequest {
  readonly name: string;
  readonly source: DatasetSource;
  readonly reloads: number;
  readonly engine: number;
  readonly primaryKey: string | null;
  readonly receivedAtMicros: number | undefined;
  readonly sourceAsOfMicros: number | undefined;
}

/** The data a component gives a dataset: where it comes from, and what it loads with. */
type DatasetData = Pick<
  LoadRequest,
  "primaryKey" | "receivedAtMicros" | "source" | "sourceAsOfMicros"
>;

/** A load's outcome, with the request it answered. */
interface Settled {
  readonly request: LoadRequest;
  readonly state: LoadState;
}

const idle: LoadState = {
  error: null,
  progress: null,
  refreshError: null,
  refreshFailedAtMicros: null,
  rows: null,
  status: "idle",
};
const loading: LoadState = { ...idle, status: "loading" };

/** A dataset that has no rows to show, for `error`. */
function failed(error: string): LoadState {
  return { ...idle, error, status: "failed" };
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** The options a request loads with. */
function optionsOf({ primaryKey, receivedAtMicros, sourceAsOfMicros }: LoadRequest): LoadOptions {
  return {
    primaryKey,
    ...(receivedAtMicros === undefined ? {} : { receivedAtMicros }),
    ...(sourceAsOfMicros === undefined ? {} : { sourceAsOfMicros }),
  };
}

/** A copy of bytes the app holds, once they are known to be within the byte limit, so a buffer too large is refused
 * before it is copied. */
function copyOf(name: string, bytes: ArrayBuffer): ArrayBuffer {
  checkBytes(name, bytes, loadLimits().maxArrowBytes);
  return structuredClone(bytes);
}

/** How a load runs: who hears where it stands, and what says nobody waits for it any more. */
interface Running {
  readonly progress: (state: LoadProgress) => void;
  readonly signal: AbortSignal;
}

/** What one load's source is given. Its requests end when nobody waits for the load, or when it is `over`, so that a
 * response the source did not return stays nowhere; one asked for later than that, as by a source that waited for its
 * token, starts no engine. */
function contextOf(client: ParallaxClient, signal: AbortSignal, over: AbortSignal): SourceContext {
  return {
    fetch: async (input, init = {}) => {
      const own = init.signal ?? null;
      const ends = AbortSignal.any(own === null ? [signal, over] : [signal, over, own]);
      ends.throwIfAborted();
      return client.fetch(input, { ...init, signal: ends });
    },
    signal,
  };
}

/** Loads a request's source, telling `progress` where it stands, and settling to the load's state. */
async function load(
  client: ParallaxClient,
  request: LoadRequest,
  { progress, signal }: Running,
): Promise<LoadState> {
  const { name, source } = request;
  if (client.inert) {
    // No engine starts, so nothing is fetched for it: the dataset waits as loading.
    return Promise.withResolvers<LoadState>().promise;
  }
  const over = new AbortController();
  try {
    // A copy of the app's bytes, or what its function returns.
    const bytes =
      typeof source === "function"
        ? source(contextOf(client, signal, over.signal))
        : copyOf(name, source);
    const { rows } = await client.load(name, bytes, {
      ...optionsOf(request),
      onProgress: progress,
      signal,
    });
    return { ...idle, rows, status: "loaded" };
  } catch (error: unknown) {
    return failed(describe(error));
  } finally {
    over.abort();
  }
}

/** Starts a request's load, or joins the same load another component started, applying its outcome while the effect
 * that started it holds. */
function start(
  client: ParallaxClient,
  request: LoadRequest,
  settle: (settled: Settled) => void,
): () => void {
  let live = true;
  const apply = (state: LoadState): void => {
    settle({ request, state });
  };
  const progress = (state: LoadProgress): void => {
    if (live) {
      apply({ ...loading, progress: state });
    }
  };
  const { outcome, leave } = sharedLoad(client, request, {
    progress,
    run: async (heard, signal) => load(client, request, { progress: heard, signal }),
  });
  applyWhenCurrent(outcome, () => live, apply).catch(reportUncaught);
  return () => {
    live = false;
    leave();
  };
}

export { failed, idle, loading, start };
export type {
  DatasetData,
  DatasetSource,
  DatasetStatus,
  LoadRequest,
  LoadState,
  Settled,
  SourceContext,
};
