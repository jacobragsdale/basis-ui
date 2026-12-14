/* A view's one-off requests, each answered once by its request id: a window fetched for copying and a filter's
 * values. */

import { decodeDistinct } from "#frame/distinct.ts";
import type { FrameData } from "#frame/frame.ts";
import type { DistinctValuesResult } from "#proto/parallax_pb.ts";

import { Requests } from "./pending.ts";
import { gridWindow } from "./view-types.ts";
import type { DistinctValues, ViewChannel, Viewport } from "./view-types.ts";

/** One view's one-off requests. */
class ViewRequests {
  readonly #viewId: number;
  readonly #channel: ViewChannel;
  readonly #fetches = new Requests<FrameData>();
  readonly #lists = new Requests<DistinctValues>();

  public constructor(viewId: number, channel: ViewChannel) {
    this.#viewId = viewId;
    this.#channel = channel;
  }

  public async fetch(viewport: Viewport): Promise<FrameData> {
    const value = { viewId: this.#viewId, ...gridWindow(viewport) };
    return this.#fetches.ask(() => this.#channel.send({ case: "fetchWindow", value }));
  }

  public async distinctValues(
    column: string,
    search: string,
    limit: number,
  ): Promise<DistinctValues> {
    const value = { column, limit, search, viewId: this.#viewId };
    return this.#lists.ask(() => this.#channel.send({ case: "distinctValues", value }));
  }

  /** Whether `requestId` is a fetch, whose frame answers it rather than being drawn. */
  public fetching(requestId: bigint): boolean {
    return this.#fetches.has(requestId);
  }

  public fetched(requestId: bigint, frame: FrameData): void {
    this.#fetches.resolve(requestId, frame);
  }

  public listed(requestId: bigint, result: DistinctValuesResult): void {
    if (!this.#lists.has(requestId)) {
      return;
    }
    try {
      this.#lists.resolve(requestId, {
        truncated: result.truncated,
        values: decodeDistinct(result.values),
      });
    } catch (error: unknown) {
      this.#lists.reject(requestId, error instanceof Error ? error : new Error(String(error)));
    }
  }

  /** Fails request `requestId` with the engine's refusal, and says whether it was one of these. */
  public refused(requestId: bigint, message: string): boolean {
    const error = new Error(message);
    return this.#fetches.reject(requestId, error) || this.#lists.reject(requestId, error);
  }

  /** Fails every request still waiting. */
  public failAll(reason: string): void {
    this.#fetches.failAll(reason);
    this.#lists.failAll(reason);
  }
}

export { ViewRequests };
