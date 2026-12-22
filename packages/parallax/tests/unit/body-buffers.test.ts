/* The buffers a response's body crosses to the worker in: which the worker gives back and when, and how the page reads
 * into them again and waits when the worker holds enough. */

import { describe, expect, test, vi } from "vite-plus/test";

import { BodyBuffers, BodyPieces, bufferBytes, mostHeldBytes } from "#engine/body-buffers.ts";
import type { BrowserEngine } from "#engine/browser-engine.ts";
import type { Loaded } from "#engine/limits.ts";
import type { FromWorker } from "#engine/messages.ts";
import { WorkerLoads } from "#engine/worker-loads.ts";
import type { Worker as Engine } from "#wasm/parallax_wasm.js";

import { engineWithWorker } from "./fake-worker.ts";
import type { FakeWorker } from "./fake-worker.ts";

/** A piece of `bytes` bytes at the start of a buffer of the size the page reads into. */
function pieceOf(bytes: number): Uint8Array<ArrayBuffer> {
  return new Uint8Array(new ArrayBuffer(bufferBytes), 0, bytes);
}

/** The worker's side of a body whose pieces, of these sizes, the engine has been handed. */
function handedOver(sizes: readonly number[]): {
  readonly pieces: BodyPieces;
  readonly buffers: readonly ArrayBuffer[];
} {
  const pieces = new BodyPieces();
  const made = sizes.map((size) => pieceOf(size));
  for (const piece of made) {
    pieces.push(piece);
  }
  pieces.handOver(() => undefined);
  return { buffers: made.map((piece) => piece.buffer), pieces };
}

describe("the pieces of a body in the worker", () => {
  test("give back the buffers the engine has read to the end of, never one it is part way through", () => {
    const { buffers, pieces } = handedOver([100, 50, 200]);
    expect(pieces.spent(99, false)).toBeNull();
    expect(pieces.spent(149, false)).toStrictEqual({ buffers: [buffers[0]], most: mostHeldBytes });
    // A piece that ends exactly where the engine stands is read, and each goes back once.
    expect(pieces.spent(150, false)?.buffers).toStrictEqual([buffers[1]]);
    expect(pieces.spent(150, false)).toBeNull();
    expect(pieces.spent(350, true)?.buffers).toStrictEqual([buffers[2]]);
  });

  test("keep a piece that has come and that the engine has not been handed", () => {
    const { pieces } = handedOver([100]);
    pieces.push(pieceOf(10));
    expect(pieces.handedOver).toBe(false);
    expect(pieces.spent(1000, false)?.buffers).toHaveLength(1);
  });

  test("let more come when the engine waits for a batch larger than the worker holds", () => {
    const { pieces } = handedOver([]);
    pieces.push(new Uint8Array(mostHeldBytes));
    pieces.handOver(() => undefined);
    // Not while the engine still has something to read.
    expect(pieces.spent(0, false)).toBeNull();
    expect(pieces.spent(0, true)).toStrictEqual({ buffers: [], most: 2 * mostHeldBytes });
    expect(pieces.spent(0, true)).toBeNull();
  });
});

describe("the buffers the page reads a body into", () => {
  test("are read into again once they come back", () => {
    const buffers = new BodyBuffers();
    const returned = new ArrayBuffer(bufferBytes);
    buffers.sent(bufferBytes);
    buffers.returned({ buffers: [returned], most: mostHeldBytes });
    expect(buffers.take()).toBe(returned);
    expect(buffers.take()).not.toBe(returned);
  });

  test("go to the worker once half full, and a piece that fills less goes as a copy of its own size", () => {
    const buffers = new BodyBuffers();
    const half = pieceOf(bufferBytes / 2);
    expect(buffers.filled(half)).toBe(half);
    const small = pieceOf(bufferBytes / 2 - 1).fill(7);
    const sent = buffers.filled(small);
    expect([sent.buffer.byteLength, sent.at(-1)]).toStrictEqual([bufferBytes / 2 - 1, 7]);
    // Its buffer is read into next.
    expect(buffers.take()).toBe(small.buffer);
  });

  test("leave out a chunk the body made itself, of another size", () => {
    const buffers = new BodyBuffers();
    buffers.sent(3);
    buffers.returned({ buffers: [new ArrayBuffer(3)], most: mostHeldBytes });
    expect(buffers.take().byteLength).toBe(bufferBytes);
  });

  test("are let go once the body is over, whatever comes back later", () => {
    const buffers = new BodyBuffers();
    const late = new ArrayBuffer(bufferBytes);
    buffers.sent(bufferBytes);
    buffers.close();
    buffers.returned({ buffers: [late], most: mostHeldBytes });
    expect(buffers.take()).not.toBe(late);
  });
});

/** A body that is a byte stream, as the network's is, which fills each buffer it is asked to and never ends, with how
 * many it has filled and whether it was cancelled. */
function endless(): {
  readonly response: Response;
  readonly filled: () => number;
  readonly cancelled: () => boolean;
} {
  let filled = 0;
  let cancelled = false;
  const body = new ReadableStream({
    cancel: (): void => {
      cancelled = true;
    },
    pull: ({ byobRequest }: ReadableByteStreamController): void => {
      filled += 1;
      byobRequest?.respond(byobRequest.view?.byteLength ?? 0);
    },
    type: "bytes",
  });
  return { cancelled: () => cancelled, filled: () => filled, response: new Response(body) };
}

const mostPieces = Math.ceil(mostHeldBytes / bufferBytes);

/** A load of an endless body, once the page has stopped reading it because the worker holds enough. */
async function heldBack(options: { readonly signal?: AbortSignal } = {}): Promise<{
  readonly engine: BrowserEngine;
  readonly worker: FakeWorker;
  readonly loaded: Promise<Loaded>;
  readonly body: ReturnType<typeof endless>;
}> {
  const { engine, worker } = engineWithWorker();
  const body = endless();
  const loaded = engine.load("positions", body.response, options);
  loaded.catch(() => null);
  await vi.waitFor(() => {
    expect(worker.sent("load-bytes")).toHaveLength(mostPieces);
  });
  return { body, engine, loaded, worker };
}

describe("a body that comes faster than the engine reads it", () => {
  test("waits while the worker holds enough, and goes on as its buffers come back", async () => {
    const { engine, worker } = await heldBack();
    const back = worker.sent("load-bytes").slice(0, 3);
    worker.answer({
      buffers: back.map(({ bytes }) => bytes.buffer),
      id: 1,
      kind: "load-read",
      most: mostHeldBytes,
    });
    await vi.waitFor(() => {
      expect(worker.sent("load-bytes")).toHaveLength(mostPieces + back.length);
    });
    engine.close();
  });

  test("goes on when the worker says the engine needs more", async () => {
    const { engine, worker } = await heldBack();
    worker.answer({ buffers: [], id: 1, kind: "load-read", most: mostHeldBytes + bufferBytes });
    await vi.waitFor(() => {
      expect(worker.sent("load-bytes")).toHaveLength(mostPieces + 1);
    });
    engine.close();
  });

  test("is cancelled when its load is refused, and reads into no buffer that comes back after", async () => {
    const { body, loaded, worker } = await heldBack();
    worker.answer({ id: 1, kind: "failed", message: "positions: the stream is not Arrow" });
    await expect(loaded).rejects.toThrow("not Arrow");
    await vi.waitFor(() => {
      expect(body.cancelled()).toBe(true);
    });
    const filled = body.filled();
    const [first] = worker.sent("load-bytes");
    worker.answer({
      buffers: first === undefined ? [] : [first.bytes.buffer],
      id: 1,
      kind: "load-read",
      most: mostHeldBytes,
    });
    expect([body.filled(), worker.sent("load-end")]).toStrictEqual([filled, []]);
  });

  test("is cancelled when nothing waits for its load, which tells the worker", async () => {
    const controller = new AbortController();
    const { body, worker } = await heldBack({ signal: controller.signal });
    controller.abort();
    await vi.waitFor(() => {
      expect(worker.sent("load-end")).toHaveLength(1);
    });
    expect(worker.sent("load-end")[0]?.error).toContain("was cancelled");
    expect(body.cancelled()).toBe(true);
    expect(worker.sent("load-bytes")).toHaveLength(mostPieces);
  });

  test("is cancelled when the engine stops", async () => {
    const { body, engine, loaded } = await heldBack();
    engine.close();
    await expect(loaded).rejects.toThrow("Parallax was closed");
    await vi.waitFor(() => {
      expect(body.cancelled()).toBe(true);
    });
  });
});

/** The engine as a load sees it, which reads `read` bytes of the body by each step, `null` where it cannot say, and
 * ends once its stream has. */
function steppingEngine(reads: readonly (number | null)[]): Engine {
  let step = 0;
  let ended = false;
  const engine = {
    abandonLoad: (): void => undefined,
    addLoadBytes: (): void => undefined,
    beginLoad: (): void => undefined,
    endLoadBytes: (): void => {
      ended = true;
    },
    finishLoad: (): bigint => 1n,
    refresh: (): readonly unknown[] => [],
    stepLoad: (): unknown => {
      const readBytes = reads[Math.min(step, reads.length - 1)];
      step += 1;
      return { ended, rows: 0, waiting: !ended, ...(readBytes === null ? {} : { readBytes }) };
    },
  };
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the parts of the engine a load calls.
  return engine as unknown as Engine;
}

/** What the worker's loads posted, and the buffers each message moved. */
function loadsPosting(): {
  readonly loads: WorkerLoads;
  readonly posted: FromWorker[];
  readonly moved: Transferable[];
} {
  // A worker has it, and Node does not.
  vi.stubGlobal("reportError", vi.fn());
  const posted: FromWorker[] = [];
  const moved: Transferable[] = [];
  const loads = new WorkerLoads({
    post: (message, transfer = []): void => {
      posted.push(message);
      moved.push(...transfer);
    },
    reply: () => undefined,
    run: (work) => work(),
    trapped: () => false,
  });
  return { loads, moved, posted };
}

const request = {
  bytes: null,
  dataset: "positions",
  expectedBytes: null,
  fetched: null,
  id: 1,
  kind: "load",
  maxBytes: 1000,
  maxRows: 10,
  nowMicros: 0,
  primaryKey: null,
  sourceAsOfMicros: null,
} as const;

test("a worker waiting for the rest of a batch makes room past however much it holds", () => {
  const pieces = new BodyPieces();
  // One chunk of a body that is not a byte stream, more than twice what the worker holds.
  pieces.push(new Uint8Array(mostHeldBytes * 2 + 1));
  pieces.handOver(() => undefined);
  const spent = pieces.spent(0, true);
  expect(spent).toStrictEqual({ buffers: [], most: mostHeldBytes * 4 });
});

describe("the worker's load of a body", () => {
  test("moves back the buffers the engine has read, and none once the body has ended", async () => {
    const { loads, moved, posted } = loadsPosting();
    const [first, second] = [pieceOf(100), pieceOf(100)];
    loads.start(steppingEngine([150, 200]), request);
    loads.bytes({ bytes: first, id: 1, kind: "load-bytes" });
    loads.bytes({ bytes: second, id: 1, kind: "load-bytes" });
    await vi.waitFor(() => {
      expect(posted).toStrictEqual([
        { buffers: [first.buffer], id: 1, kind: "load-read", most: mostHeldBytes },
      ]);
    });
    expect(moved).toStrictEqual([first.buffer]);
    loads.end({ error: null, id: 1, kind: "load-end" });
    await vi.waitFor(() => {
      expect(posted.at(-1)).toStrictEqual({ id: 1, kind: "loaded", rows: 1 });
    });
    expect(moved).toHaveLength(1);
  });

  test("moves nothing back for a load given up part way", async () => {
    const { loads, moved, posted } = loadsPosting();
    loads.start(steppingEngine([0]), request);
    loads.bytes({ bytes: pieceOf(100), id: 1, kind: "load-bytes" });
    loads.end({ error: "the connection was lost", id: 1, kind: "load-end" });
    await vi.waitFor(() => {
      expect(posted).toStrictEqual([{ id: 1, kind: "failed", message: "the connection was lost" }]);
    });
    expect(moved).toStrictEqual([]);
  });

  test("ends all the same on an engine that does not say how far it has read", async () => {
    const { loads, moved, posted } = loadsPosting();
    loads.start(steppingEngine([null]), request);
    loads.bytes({ bytes: pieceOf(100), id: 1, kind: "load-bytes" });
    loads.end({ error: null, id: 1, kind: "load-end" });
    await vi.waitFor(() => {
      expect(posted).toStrictEqual([{ id: 1, kind: "loaded", rows: 1 }]);
    });
    expect(moved).toStrictEqual([]);
  });
});
