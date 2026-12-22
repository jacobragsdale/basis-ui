import { describe, expect, test } from "vite-plus/test";

import { BrowserEngine } from "#engine/browser-engine.ts";
import type { ViewHandle } from "#engine/view.ts";
import type { FrameData } from "#frame/frame.ts";
import { parseLayout } from "#layout/layout.ts";

import { arriving, batchRows, batchedStream } from "./arriving.ts";
import {
  byFund,
  countedBytes,
  hugeBytes,
  positionsBytes,
  startCappedWorker,
  startWorker,
} from "./data.ts";

/** Opens a view of `dataset` and waits for its first frame. */
async function firstFrame(
  engine: BrowserEngine,
  dataset: string,
): Promise<{ readonly frame: FrameData; readonly view: ViewHandle }> {
  const { promise, resolve, reject } = Promise.withResolvers<FrameData>();
  const connection = await engine.connectionFor(dataset);
  const layout = JSON.stringify(parseLayout({ ...byFund, dataset }));
  const view = connection.open(dataset, layout, {
    error: (message) => {
      reject(new Error(message));
    },
    frame: resolve,
  });
  view.setViewport({ columnCount: 10, firstColumn: 0, firstRow: 0, rowCount: 10 });
  return { frame: await promise, view };
}

/** A pivot frame's rows as their labels and their sums' text. */
function rowsOf(frame: FrameData): readonly (readonly string[])[] {
  return Array.from({ length: frame.rowCount }, (_entry, row) => [
    frame.tree?.label(row) ?? "",
    frame.columns[0]?.text(row) ?? "",
  ]);
}

describe("the engine's real worker", () => {
  test("loads an Arrow table the page made, and pivots it", async () => {
    const engine = new BrowserEngine(startWorker);
    await expect(engine.load("positions", positionsBytes())).resolves.toStrictEqual({
      dataset: "positions",
      rows: 6,
    });
    const { frame, view } = await firstFrame(engine, "positions");
    expect(rowsOf(frame)).toStrictEqual([
      ["Total", "652.75"],
      ["Atlas", "250.75"],
      ["Boreal", "402.00"],
    ]);
    view.close();
    engine.close();
  });

  test("answers a scroll while it writes a large export", async () => {
    const worker = startWorker();
    const sent: unknown[] = [];
    worker.addEventListener("message", ({ data }: MessageEvent<{ readonly kind: unknown }>) => {
      sent.push(data.kind);
    });
    const engine = new BrowserEngine(() => worker);
    const rows = 200_000;
    await engine.load("counted", countedBytes(rows));
    const connection = await engine.connectionFor("counted");
    const layout = JSON.stringify(parseLayout({ dataset: "counted" }));
    let { promise, resolve } = Promise.withResolvers<FrameData>();
    const view = connection.open("counted", layout, {
      frame: (frame) => {
        resolve(frame);
      },
    });
    view.setViewport({ columnCount: 1, firstColumn: 0, firstRow: 0, rowCount: 10 });
    await promise;
    sent.length = 0;
    ({ promise, resolve } = Promise.withResolvers<FrameData>());
    const exported = engine.export(layout, "csv");
    view.setViewport({ columnCount: 1, firstColumn: 0, firstRow: 150_000, rowCount: 10 });
    expect((await promise).columns[0]?.text(0)).toBe("150,000.00");
    const lines = (await (await exported).text()).trimEnd().split("\n");
    expect(lines).toHaveLength(rows + 1);
    expect(lines.at(-1)).toBe("199999.0");
    expect(sent.slice(0, 3)).toStrictEqual(["chunk", "reply", "chunk"]);
    expect(sent.at(-1)).toBe("exported");
    engine.close();
  });
});

describe("the engine's real worker, given a response", () => {
  test("holds every row of a body read into buffers used again and again", async () => {
    // 3 MB in batches of 8 kB, read 128 kB at a time.
    const batches = 400;
    const { bytes } = batchedStream(batches);
    const { promise: buffersBack, resolve } = Promise.withResolvers<null>();
    const worker = startWorker();
    worker.addEventListener("message", ({ data }: MessageEvent<{ readonly kind: unknown }>) => {
      if (data.kind === "load-read") {
        resolve(null);
      }
    });
    const engine = new BrowserEngine(() => worker);
    // A byte stream, as the network's bodies are, whose second half comes once the first half's buffers are back.
    const body = new ReadableStream({
      start: async (controller): Promise<void> => {
        controller.enqueue(bytes.slice(0, bytes.length / 2));
        await buffersBack;
        controller.enqueue(bytes.slice(bytes.length / 2));
        controller.close();
      },
      type: "bytes",
    });
    const { rows } = await engine.load("batched", new Response(body));
    expect(rows).toBe(batches * batchRows);
    const layout = JSON.stringify(parseLayout({ dataset: "batched" }));
    const lines = (await (await engine.export(layout, "csv")).text()).trimEnd().split("\n");
    expect(lines.slice(1)).toStrictEqual(
      Array.from({ length: rows }, (_entry, row) => `${String(row)}.0`),
    );
    engine.close();
  });
});

describe("the engine's real worker, given a request to send", () => {
  test("loads every row of the response itself, and sends the page none of its bytes", async () => {
    const batches = 400;
    const { bytes } = batchedStream(batches);
    const url = URL.createObjectURL(new Blob([bytes.slice()]));
    const worker = startWorker();
    const sent: unknown[] = [];
    worker.addEventListener("message", ({ data }: MessageEvent<{ readonly kind: unknown }>) => {
      sent.push(data.kind);
    });
    const engine = new BrowserEngine(() => worker);
    const response = await engine.fetch(url);
    expect(response.status).toBe(200);
    const { rows } = await engine.load("batched", response);
    expect(rows).toBe(batches * batchRows);
    // No buffer goes back to the page, which read none of the body.
    expect(new Set(sent)).toStrictEqual(new Set(["fetched", "reply", "progress", "loaded"]));
    const layout = JSON.stringify(parseLayout({ dataset: "batched" }));
    const lines = (await (await engine.export(layout, "csv")).text()).trimEnd().split("\n");
    expect(lines.slice(1)).toStrictEqual(
      Array.from({ length: rows }, (_entry, row) => `${String(row)}.0`),
    );
    URL.revokeObjectURL(url);
    await expect(engine.fetch(url)).rejects.toThrow(TypeError);
    engine.close();
  });
});

describe("the engine's real worker, while a response is slow to arrive", () => {
  test("loads and drops other datasets meanwhile, and the slow one in its own order", async () => {
    const engine = new BrowserEngine(startWorker);
    // One response stops before its first byte, and another after its first batch.
    const silent = arriving({ bytes: batchedStream(2).bytes, first: 0 });
    const slow = arriving(batchedStream(3));
    const done: string[] = [];
    const loaded = async (dataset: string, body: ArrayBuffer | Response): Promise<void> => {
      const { rows } = await engine.load(dataset, body);
      done.push(`${dataset} ${String(rows)}`);
    };
    const waiting = [loaded("silent", silent.response), loaded("slow", slow.response)];
    await loaded("positions", positionsBytes());
    await engine.unload("positions");
    await loaded("positions", positionsBytes());
    // A reload waits for the load of its own dataset before it.
    waiting.push(loaded("slow", batchedStream(1).bytes.slice().buffer));
    await loaded("trades", positionsBytes());
    expect(done).toStrictEqual(["positions 6", "positions 6", "trades 6"]);
    slow.release();
    silent.release();
    await Promise.all(waiting);
    expect(done.filter((load) => load.startsWith("slow"))).toStrictEqual([
      "slow 3000",
      "slow 1000",
    ]);
    expect(done).toContain("silent 2000");
    engine.close();
  });
});

describe("the engine's real worker, out of memory", () => {
  const reason =
    "The engine in this page stopped after a fatal error (RuntimeError: unreachable), most likely because it ran out of memory.";

  test("traps, and fails its loads and views with the reason", async () => {
    const engine = new BrowserEngine(startCappedWorker);
    const restarts: string[] = [];
    engine.onRestart((given) => {
      restarts.push(given);
    });
    await engine.load("positions", positionsBytes());
    const { view } = await firstFrame(engine, "positions");
    await expect(engine.load("huge", hugeBytes())).rejects.toThrow(reason);
    expect(view.isClosed).toBe(true);
    expect(restarts).toStrictEqual([expect.stringContaining(reason) as unknown]);
    engine.close();
  });

  test("starts again empty, and the data loads and pivots again", async () => {
    const engine = new BrowserEngine(startCappedWorker);
    await engine.load("positions", positionsBytes());
    await expect(engine.load("huge", hugeBytes())).rejects.toThrow(reason);
    await expect(engine.holds("positions")).resolves.toBe(false);
    await engine.load("positions", positionsBytes());
    const { frame } = await firstFrame(engine, "positions");
    expect(rowsOf(frame)[0]).toStrictEqual(["Total", "652.75"]);
    engine.close();
  });
});

describe("the package's built worker", () => {
  test("finds its engine beside it, as an app's bundler serves them", async () => {
    const engine = new BrowserEngine(
      () => new Worker(new URL("../../dist/worker.mjs", import.meta.url), { type: "module" }),
    );
    await expect(engine.load("positions", positionsBytes())).resolves.toMatchObject({ rows: 6 });
    const { frame } = await firstFrame(engine, "positions");
    expect(rowsOf(frame)[0]).toStrictEqual(["Total", "652.75"]);
    engine.close();
  });
});
