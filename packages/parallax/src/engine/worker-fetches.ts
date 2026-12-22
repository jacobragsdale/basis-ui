/* The requests the page has the worker send, for a dataset's source to load. The body of a response that succeeded stays
 * here until a load reads it, so that a large one never crosses the page's thread: reading one there took a slow
 * desktop's page seconds, a chunk at a time, in which it answered no one. A response that did not succeed goes back
 * whole, for the page to read why. */

import type { FetchedReply, FetchRequest, FromWorker } from "./messages.ts";
import { contentLength } from "./stream.ts";

/** A body kept for a load to read, and what cancels it. */
interface KeptBody {
  readonly body: ReadableStream<Uint8Array>;
  readonly signal: AbortSignal;
}

/** One request until the page ends it: what cancels it, and its response's body, once it has come. */
interface Sent {
  readonly controller: AbortController;
  body: ReadableStream<Uint8Array> | null;
}

/** Sends the page a message, moving the buffers in `transfer`. */
type Post = (message: FromWorker, transfer?: Transferable[]) => void;

/** The requests the worker has sent and the page has not ended. */
class WorkerFetches {
  readonly #post: Post;
  readonly #sent = new Map<number, Sent>();

  public constructor(post: Post) {
    this.#post = post;
  }

  /** Sends a request and answers with its response, or with why none came. */
  public send(request: FetchRequest): void {
    const sent: Sent = { body: null, controller: new AbortController() };
    this.#sent.set(request.id, sent);
    this.#answer(request, sent).catch((error: unknown) => {
      this.#sent.delete(request.id);
      const message = error instanceof Error ? error.message : String(error);
      this.#post({ id: request.id, kind: "unsent", message });
    });
  }

  /** Ends a request: its body stops coming, a load that reads it fails, and one that no load took is let go. */
  public cancel(id: number): void {
    this.#sent.get(id)?.controller.abort();
    this.#sent.delete(id);
  }

  /** The body kept of request `id`, for the one load that reads it, or null once the page has ended the request. */
  public take(id: number): KeptBody | null {
    const sent = this.#sent.get(id);
    if (sent === undefined || sent.body === null) {
      return null;
    }
    const { body, controller } = sent;
    sent.body = null;
    return { body, signal: controller.signal };
  }

  async #answer({ id, kind: _kind, url, ...init }: FetchRequest, sent: Sent): Promise<void> {
    // oxlint-disable-next-line basis/no-fetch -- it sends what the page's own source asked for, already signed.
    const response = await fetch(url, { ...init, signal: sent.controller.signal });
    if (response.type === "opaque" || response.type === "opaqueredirect") {
      // Neither says its status or gives its body, and no load can read either.
      throw new TypeError(
        `${url} answered with ${response.type === "opaque" ? "a response from another origin that does not share it" : "a redirect the request does not follow"}, which cannot be loaded.`,
      );
    }
    const { headers, redirected, status, statusText } = response;
    const reply: Omit<FetchedReply, "body"> = {
      headers: [...headers],
      id,
      kind: "fetched",
      length: contentLength(response),
      redirected,
      status,
      statusText,
      url: response.url,
    };
    if (response.ok && response.body !== null) {
      sent.body = response.body;
      this.#post({ ...reply, body: null });
      return;
    }
    const body = await response.arrayBuffer();
    this.#post({ ...reply, body }, [body]);
  }
}

export { WorkerFetches };
export type { KeptBody };
