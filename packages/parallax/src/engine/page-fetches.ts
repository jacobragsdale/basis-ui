/* The page's side of a request the engine's worker sends, as `worker-fetches.ts` says. The page gets a `Response` with
 * the answer's status and headers, to check and retry as it would one of its own. When it succeeded, its body stays in
 * the worker, and the page passes the response to a load, which tells the worker to read it. */

import type { Answered } from "./answers.ts";
import type { FetchRequest } from "./messages.ts";
import type { WorkerPort } from "./port.ts";

/** Where a body that stays in a worker is: the worker, the request it keeps it under, and its length, if known. */
interface Kept {
  readonly worker: WorkerPort;
  readonly id: number;
  readonly length: number | null;
}

/** The responses whose bodies are in a worker and that no load has taken. */
const keptBodies = new WeakMap<Response, Kept>();

/** Where `response`'s body is, if a worker keeps it, for the one load that takes it. */
function takeKept(response: Response): Kept | null {
  const kept = keptBodies.get(response) ?? null;
  keptBodies.delete(response);
  return kept;
}

/** A request as the worker sends it, read by the browser's own `Request`: its address made whole against the page's, its
 * headers and its choices checked and filled in, and its body read. */
async function messageOf(request: Request): Promise<Omit<FetchRequest, "id">> {
  const { cache, credentials, integrity, method, mode, redirect, url } = request;
  return {
    body: request.body === null ? null : await request.arrayBuffer(),
    cache,
    credentials,
    headers: [...request.headers],
    integrity,
    kind: "fetch",
    method,
    // A page's code cannot make a request that navigates.
    mode: mode === "navigate" ? "same-origin" : mode,
    redirect,
    url,
  };
}

/** What stands for a body that stays in the worker: `cancel` ends the request, and reading it says what to do. */
function bodyElsewhere(cancel: () => void): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>(
    {
      cancel,
      pull: (controller): void => {
        controller.error(
          new Error(
            "The body of a response from the source's own fetch goes straight to the engine: return the response, once, without reading it, or call the page's fetch to read it.",
          ),
        );
      },
    },
    { highWaterMark: 0 },
  );
}

/** The response to a request the worker sent, from what it answered. Throws the `TypeError` that `fetch` throws when no
 * response came. */
function responseOf(
  answer: Answered,
  { worker, cancel }: { readonly worker: WorkerPort; readonly cancel: () => void },
): Response {
  if (answer.kind === "unsent") {
    throw new TypeError(answer.message);
  }
  if (answer.kind !== "fetched") {
    throw new Error("The parallax worker answered a request with something else.");
  }
  const { body, headers, id, length, redirected, status, statusText, url } = answer;
  // A status such as 204 takes no body, not even an empty one.
  const given = body?.byteLength === 0 ? null : body;
  const response = new Response(body === null ? bodyElsewhere(cancel) : given, {
    headers,
    status,
    statusText,
  });
  // A response made in the page has no address of its own, which a failure names.
  Object.defineProperties(response, { redirected: { value: redirected }, url: { value: url } });
  if (body === null) {
    keptBodies.set(response, { id, length, worker });
  }
  return response;
}

export { messageOf, responseOf, takeKept };
export type { Kept };
