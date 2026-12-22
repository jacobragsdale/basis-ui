import { describe, expect, test, vi } from "vite-plus/test";

import { ParallaxClient } from "#engine/client.ts";
import type { ClientOptions, Restart } from "#engine/client.ts";
import { parseToWorker } from "#engine/messages.ts";

import { fakeWorkers } from "./fake-worker.ts";

const trap = { kind: "trapped", message: "RuntimeError: unreachable" };

/** Unloads a dataset `count` times, each answered by a worker whose memory has outgrown its tables. */
async function plannedRestarts(
  parallax: ParallaxClient,
  workers: ReturnType<typeof fakeWorkers>,
  count: number,
): Promise<void> {
  if (count === 0) {
    return;
  }
  const unloaded = parallax.unload("positions");
  const [request] = workers.current().sent("unload");
  workers.current().answer({ heldBytes: 0, id: request?.id, kind: "unloaded", memoryBytes: 1000 });
  await unloaded;
  // The restart waits for the answer's own continuations.
  await Promise.resolve();
  await plannedRestarts(parallax, workers, count - 1);
}

/** A client on fake workers, with a clock the test moves, and the restarts it reports. */
function client(options: ClientOptions = {}): {
  readonly parallax: ParallaxClient;
  readonly workers: ReturnType<typeof fakeWorkers>;
  readonly restarts: Restart[];
  readonly time: { now: number };
} {
  const workers = fakeWorkers();
  const time = { now: 0 };
  const parallax = new ParallaxClient(workers.start, { now: (): number => time.now, ...options });
  const restarts: Restart[] = [];
  parallax.onRestart((restart) => {
    restarts.push(restart);
  });
  return { parallax, restarts, time, workers };
}

describe(ParallaxClient, () => {
  test("starts its worker on first use, or when prewarmed", () => {
    const { parallax, workers } = client();
    expect([workers.all.length, parallax.generation]).toStrictEqual([0, 0]);
    parallax.prewarm();
    parallax.prewarm();
    expect([workers.all.length, parallax.generation]).toStrictEqual([1, 1]);
  });

  test("ends its worker when closed, and starts another on the next use", () => {
    const { parallax, workers } = client();
    parallax.prewarm();
    parallax.close();
    expect(workers.current().terminated).toBe(true);
    parallax.load("positions", new ArrayBuffer(8)).catch(() => null);
    expect([workers.all.length, parallax.generation]).toStrictEqual([2, 2]);
  });

  test("recovers from a planned restart, which gives memory back, and does not count it", async () => {
    const { parallax, workers, restarts } = client({ restartAboveBytes: 100 });
    await expect(parallax.unload("positions")).resolves.toBeNull();
    parallax.prewarm();
    await plannedRestarts(parallax, workers, 4);
    expect(workers.all).toHaveLength(5);
    expect(restarts.map((restart) => restart.recover)).toStrictEqual([true, true, true, true]);
    workers.current().answer(trap);
    expect(restarts.at(-1)?.recover).toBe(true);
  });

  test("tells its listeners of a restart, to recover from", () => {
    const { parallax, workers, restarts } = client();
    parallax.prewarm();
    workers.current().answer(trap);
    expect(restarts).toStrictEqual([
      {
        reason: expect.stringContaining("RuntimeError: unreachable") as unknown,
        recover: true,
        reloadAll: false,
      },
    ]);
    expect(parallax.generation).toBe(2);
  });

  test("says not to recover once the engine keeps stopping, and to recover again five minutes on", () => {
    const { parallax, workers, restarts, time } = client();
    parallax.prewarm();
    for (const at of [0, 10_000, 20_000, 320_001]) {
      time.now = at;
      workers.current().answer(trap);
    }
    expect(restarts.map((restart) => restart.recover)).toStrictEqual([true, true, false, true]);
    expect(restarts[2]?.reason).toContain("parallax leaves it stopped: reload the page");
  });

  test("says not to recover from an engine that stops each time its data has loaded again, however long that takes", () => {
    const { parallax, workers, restarts, time } = client();
    parallax.prewarm();
    // A table that takes 40 seconds to arrive, and runs the engine out of memory each time it has.
    for (const at of [0, 40_000, 80_000, 120_000]) {
      time.now = at;
      workers.current().answer(trap);
    }
    expect(restarts.map((restart) => restart.recover)).toStrictEqual([true, true, false, false]);
  });

  test("drops everything when renewed, as for another user, telling its listeners of a planned restart", () => {
    const { parallax, workers, restarts } = client();
    parallax.prewarm();
    for (let renewal = 0; renewal < 4; renewal += 1) {
      parallax.renew("another user");
    }
    expect([workers.all.length, workers.current().terminated]).toStrictEqual([1, true]);
    expect(restarts.at(-1)).toStrictEqual({
      reason: "another user",
      recover: true,
      reloadAll: true,
    });
    // The next use starts a new engine, and renewals are never counted against recovering.
    parallax.prewarm();
    workers.current().answer(trap);
    expect([workers.all.length, restarts.at(-1)?.recover]).toStrictEqual([3, true]);
  });

  test("starts another engine after one that did not start, asking for the data again twice, a little later each time", async () => {
    vi.useFakeTimers();
    const { parallax, workers, restarts, time } = client();
    const failed = parallax.load("positions", new ArrayBuffer(8));
    workers.current().crash("Failed to fetch a worker script");
    await expect(failed).rejects.toThrow("Failed to fetch a worker script");
    expect([parallax.running, restarts]).toStrictEqual([false, []]);
    await vi.advanceTimersByTimeAsync(1000);
    expect(restarts).toStrictEqual([
      {
        reason: expect.stringContaining("Failed to fetch a worker script") as unknown,
        recover: true,
        reloadAll: true,
      },
    ]);
    // The listeners load their data again, on a new engine, whose download fails.
    parallax.prewarm();
    workers.current().answer({ kind: "fatal", message: "the parallax engine did not start" });
    await vi.advanceTimersByTimeAsync(4999);
    expect(restarts).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(restarts).toHaveLength(2);
    // The third in a row is left until the page asks, as the next component that loads a dataset does.
    parallax.prewarm();
    workers.current().crash("Failed to fetch a worker script");
    await vi.advanceTimersByTimeAsync(60_000);
    expect([restarts.length, workers.all.length]).toStrictEqual([2, 3]);
    const loaded = parallax.load("positions", new ArrayBuffer(8));
    workers.current().answer({ id: 1, kind: "loaded", rows: 6 });
    await expect(loaded).resolves.toStrictEqual({ dataset: "positions", rows: 6 });
    // Five minutes on, the count starts again.
    time.now = 300_000;
    workers.current().crash("the worker stopped");
    await vi.advanceTimersByTimeAsync(1000);
    expect(restarts).toHaveLength(3);
    vi.useRealTimers();
  });

  test("asks for nothing again once it is closed", async () => {
    vi.useFakeTimers();
    const { parallax, workers, restarts } = client();
    parallax.prewarm();
    workers.current().crash("Failed to fetch a worker script");
    parallax.close();
    // The next engine is another's, whatever the closed one's worker still reports.
    parallax.prewarm();
    const [first] = workers.all;
    parallax.close();
    parallax.prewarm();
    workers.all.at(-2)?.crash("the worker stopped");
    first?.crash("the worker stopped");
    await vi.advanceTimersByTimeAsync(60_000);
    expect([restarts, parallax.running]).toStrictEqual([[], true]);
    vi.useRealTimers();
  });

  test("stops telling a listener that stopped listening", () => {
    const { parallax, workers } = client();
    const heard: Restart[] = [];
    const stop = parallax.onRestart((restart) => {
      heard.push(restart);
    });
    stop();
    parallax.prewarm();
    workers.current().answer(trap);
    expect(heard).toStrictEqual([]);
  });
});

describe(parseToWorker, () => {
  test("reads the page's messages", () => {
    const bytes = new ArrayBuffer(8);
    const load = {
      bytes,
      dataset: "x",
      expectedBytes: null,
      fetched: null,
      id: 1,
      kind: "load",
      maxBytes: 100,
      maxRows: 10,
      nowMicros: 5,
      primaryKey: null,
    };
    expect(parseToWorker({ ...load, sourceAsOfMicros: null })).toStrictEqual({
      ...load,
      sourceAsOfMicros: null,
    });
    const exporting = {
      format: "csv",
      id: 2,
      kind: "export",
      layout: "{}",
      loadVersion: null,
    };
    expect(parseToWorker(exporting)).toStrictEqual(exporting);
    expect(parseToWorker({ bytes: new Uint8Array(2), kind: "message" })).toMatchObject({
      kind: "message",
    });
  });

  test("reads a load of a response's body, and the body's chunks and end", () => {
    const streamed = {
      bytes: null,
      dataset: "x",
      expectedBytes: 64,
      fetched: 2,
      id: 1,
      kind: "load",
      maxBytes: 100,
      maxRows: 10,
      nowMicros: 5,
      primaryKey: null,
      sourceAsOfMicros: null,
    };
    expect(parseToWorker(streamed)).toStrictEqual(streamed);
    const chunk = { bytes: new Uint8Array(4), id: 1, kind: "load-bytes" };
    expect(parseToWorker(chunk)).toStrictEqual(chunk);
    for (const error of [null, "the network dropped"]) {
      const end = { error, id: 1, kind: "load-end" };
      expect(parseToWorker(end)).toStrictEqual(end);
    }
    expect(parseToWorker({ bytes: "not bytes", id: 1, kind: "load-bytes" })).toBeNull();
    expect(parseToWorker({ error: 5, id: 1, kind: "load-end" })).toBeNull();
  });

  test("reads a request the worker is to send, and its end", () => {
    const request = {
      body: null,
      cache: "no-store",
      credentials: "same-origin",
      headers: [["accept", "*/*"]],
      id: 1,
      integrity: "",
      kind: "fetch",
      method: "GET",
      mode: "cors",
      redirect: "follow",
      url: "https://desk.test/api/positions",
    };
    expect(parseToWorker(request)).toStrictEqual(request);
    expect(parseToWorker({ ...request, headers: [["accept"]] })).toBeNull();
    expect(parseToWorker({ ...request, cache: "sometimes" })).toBeNull();
    const cancel = { id: 1, kind: "fetch-cancel" };
    expect(parseToWorker(cancel)).toStrictEqual(cancel);
  });

  test.each([
    null,
    [],
    { kind: "copy" },
    { bytes: "text", kind: "message" },
    {
      bytes: new Uint8Array(1),
      dataset: "x",
      id: -1,
      kind: "load",
      maxRows: 1,
      nowMicros: 1,
      primaryKey: null,
    },
    { format: "pdf", id: 1, kind: "export", layout: "{}", loadVersion: null, maxCells: 1 },
  ])("refuses %j", (data) => {
    expect(parseToWorker(data)).toBeNull();
  });
});
