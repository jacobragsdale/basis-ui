import { describe, expect, test, vi } from "vite-plus/test";

import { engineWithWorker } from "./fake-worker.ts";

const gib = 1024 ** 3;
const layout = '{"version":1,"dataset":"positions"}';

type Holding = ReturnType<typeof engineWithWorker> & { readonly restarts: [string, boolean][] };

/** An engine holding `positions`, on fake workers, with the restarts it reports. */
async function holding(): Promise<Holding> {
  const started = engineWithWorker();
  const loaded = started.engine.load("positions", new ArrayBuffer(8));
  started.worker.answer({ id: 1, kind: "loaded", rows: 3 });
  await loaded;
  const restarts: [string, boolean][] = [];
  started.engine.onRestart((reason, planned) => {
    restarts.push([reason, planned]);
  });
  return { ...started, restarts };
}

describe("the engine's unloads", () => {
  test("drop the dataset in the worker and say what its memory holds", async () => {
    const { engine, worker, restarts } = await holding();
    const unloaded = engine.unload("positions");
    expect(worker.sent("unload")).toStrictEqual([{ dataset: "positions", id: 2, kind: "unload" }]);
    // Views of it now say it is not loaded, without waiting for the worker.
    await expect(engine.holds("positions")).resolves.toBe(false);
    worker.answer({ heldBytes: 0, id: 2, kind: "unloaded", memoryBytes: 0.3 * gib });
    await expect(unloaded).resolves.toStrictEqual({
      heldBytes: 0,
      memoryBytes: 0.3 * gib,
      restarting: false,
    });
    expect([worker.terminated, restarts]).toStrictEqual([false, []]);
  });

  test("replace a worker whose memory outgrew its tables once nothing waits, as a planned restart", async () => {
    const { engine, worker, workers, restarts } = await holding();
    const exporting = engine.export(layout, "csv");
    const unloaded = engine.unload("positions");
    worker.answer({ heldBytes: 0.3 * gib, id: 3, kind: "unloaded", memoryBytes: 1.5 * gib });
    await expect(unloaded).resolves.toMatchObject({ restarting: true });
    // The export still waits, so the worker stays until it is answered.
    expect([worker.terminated, workers.all.length]).toStrictEqual([false, 1]);
    worker.answer({ bytes: null, id: 2, kind: "exported" });
    await exporting;
    await Promise.resolve();
    expect([worker.terminated, workers.all.length, restarts]).toStrictEqual([
      true,
      2,
      [[expect.stringContaining("give back the memory"), true]],
    ]);
  });

  test("keep a worker whose tables still take most of its memory", async () => {
    const { engine, worker, restarts } = await holding();
    const unloaded = engine.unload("positions");
    worker.answer({ heldBytes: 0.9 * gib, id: 2, kind: "unloaded", memoryBytes: 1.5 * gib });
    await expect(unloaded).resolves.toMatchObject({ restarting: false });
    await Promise.resolve();
    expect([worker.terminated, restarts]).toStrictEqual([false, []]);
  });
});

describe("an unload of a first load still showing its rows", () => {
  const firstRows = { estimated: true, expectedRows: 3000, rows: 1000 };

  test("holds only what a later load shows, whatever the unloaded load still reports or how it ends", async () => {
    const { engine, worker } = engineWithWorker();
    const first = engine.load("positions", new ArrayBuffer(8));
    worker.answer({ ...firstRows, id: 1, kind: "progress", shown: true });
    await expect(engine.holds("positions")).resolves.toBe(true);
    engine.unload("positions").catch(() => null);
    // The worker reports the unloaded load's progress once more before it hears of the unload.
    worker.answer({ ...firstRows, id: 1, kind: "progress", shown: true });
    await expect(engine.holds("positions")).resolves.toBe(false);
    const second = engine.load("positions", new ArrayBuffer(8));
    worker.answer({ ...firstRows, id: 3, kind: "progress", shown: true });
    await expect(engine.holds("positions")).resolves.toBe(true);
    worker.answer({ id: 1, kind: "failed", message: "positions was unloaded" });
    await expect(first).rejects.toThrow("unloaded");
    await expect(engine.holds("positions")).resolves.toBe(true);
    worker.answer({ id: 3, kind: "loaded", rows: 3000 });
    await expect(second).resolves.toMatchObject({ rows: 3000 });
    await expect(engine.holds("positions")).resolves.toBe(true);
  });
});

describe("a body streaming to a worker that is replaced", () => {
  test("posts none of its later chunks to the worker that replaced it", async () => {
    const { engine, workers } = engineWithWorker();
    const fed: ReadableStreamDefaultController<Uint8Array>[] = [];
    const body = new ReadableStream<Uint8Array>({
      start: (controller): void => {
        fed.push(controller);
      },
    });
    const loaded = engine.load("positions", new Response(body));
    const first = workers.current();
    await vi.waitFor(() => {
      expect(first.sent("load")).toHaveLength(1);
    });
    first.answer({ kind: "trapped", message: "RuntimeError: unreachable" });
    for (const feed of fed) {
      feed.enqueue(Uint8Array.of(1, 2, 3));
      feed.close();
    }
    await expect(loaded).rejects.toThrow("ran out of memory");
    await Promise.resolve();
    const replacement = workers.current();
    expect([replacement.sent("load-bytes"), replacement.sent("load-end")]).toStrictEqual([[], []]);
  });
});
