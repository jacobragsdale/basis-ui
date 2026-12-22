/* The requests a dataset's source has the engine's worker send: what the page asks of the worker, what the source gets
 * back, and how a load takes the body that stays in the worker. */

import { describe, expect, test, vi } from "vite-plus/test";

import { liftedLimitsKey } from "#engine/limits.ts";
import type { BrowserEngine } from "#engine/browser-engine.ts";

import { engineWithWorker } from "./fake-worker.ts";
import type { FakeWorker } from "./fake-worker.ts";

const url = "https://desk.test/api/positions";

/** What the worker answers a request with when it succeeded: its body stays there. */
const kept = {
  body: null,
  headers: [["x-as-of", "today"]],
  kind: "fetched",
  length: 100,
  redirected: false,
  status: 200,
  statusText: "OK",
  url,
};

/** Has `engine`'s worker send a request, and answers it with `reply`. */
async function answered(
  engine: BrowserEngine,
  worker: FakeWorker,
  reply: object,
  init: RequestInit = {},
): Promise<Response> {
  const before = worker.sent("fetch").length;
  const fetching = engine.fetch(url, init);
  await vi.waitFor(() => {
    expect(worker.sent("fetch")).toHaveLength(before + 1);
  });
  worker.answer({ ...reply, id: worker.sent("fetch").at(-1)?.id });
  return fetching;
}

describe("a request the worker sends", () => {
  test("carries what the page's own would, its body moved", async () => {
    const { engine, worker } = engineWithWorker();
    await answered(engine, worker, kept, {
      body: "{}",
      cache: "no-store",
      headers: { authorization: "Bearer token-1" },
      method: "POST",
    });
    const [request] = worker.sent("fetch");
    expect(request).toMatchObject({ cache: "no-store", id: 1, method: "POST", url });
    expect(new Headers(request?.headers).get("authorization")).toBe("Bearer token-1");
    expect(new TextDecoder().decode(request?.body ?? undefined)).toBe("{}");
    expect(worker.transferred.at(-1)).toStrictEqual([request?.body]);
  });

  test("gives its response's status and headers, and a load the body the worker keeps", async () => {
    const { engine, worker } = engineWithWorker();
    const response = await answered(engine, worker, kept);
    expect(response.status).toBe(200);
    expect(response.headers.get("x-as-of")).toBe("today");
    const loaded = engine.load("positions", response);
    await vi.waitFor(() => {
      expect(worker.sent("load")).toMatchObject([
        { bytes: null, expectedBytes: 100, fetched: 1, id: 2 },
      ]);
    });
    worker.answer({ id: 2, kind: "loaded", rows: 5 });
    await expect(loaded).resolves.toStrictEqual({ dataset: "positions", rows: 5 });
    expect(worker.sent("load-bytes")).toStrictEqual([]);
  });

  test("says what to do when its body is read, or loaded twice", async () => {
    const { engine, worker } = engineWithWorker();
    const response = await answered(engine, worker, kept);
    engine.load("positions", response).catch(() => null);
    engine.load("positions", response).catch(() => null);
    await vi.waitFor(() => {
      expect(worker.sent("load-end")).toMatchObject([
        { error: expect.stringContaining("goes straight to the engine") as unknown },
      ]);
    });
    const other = await answered(engine, worker, kept);
    await expect(other.arrayBuffer()).rejects.toThrow("goes straight to the engine");
  });

  test("gives a failed response with its body, to read why", async () => {
    const { engine, worker } = engineWithWorker();
    const body = new TextEncoder().encode('{"title":"No such book"}').buffer;
    const response = await answered(engine, worker, { ...kept, body, status: 404 });
    expect(response.ok).toBe(false);
    await expect(response.json()).resolves.toStrictEqual({ title: "No such book" });
  });

  test("names the address of a failed response in the load's error", async () => {
    const { engine, worker } = engineWithWorker();
    const failed = { ...kept, body: new ArrayBuffer(3), status: 500 };
    const loading = engine.load("positions", await answered(engine, worker, failed));
    await expect(loading).rejects.toThrow(`${url} answered 500`);
  });

  test("gives a response that takes no body without one", async () => {
    const { engine, worker } = engineWithWorker();
    const empty = { ...kept, body: new ArrayBuffer(0), length: null, status: 204 };
    const response = await answered(engine, worker, empty);
    expect(response.body).toBeNull();
  });

  test("fails as fetch does when no response came", async () => {
    const { engine, worker } = engineWithWorker();
    const fetching = answered(engine, worker, { kind: "unsent", message: "Failed to fetch" });
    await expect(fetching).rejects.toStrictEqual(new TypeError("Failed to fetch"));
  });
});

describe("a request the worker sends, once nothing waits for it", () => {
  test("ends, with the signal's reason, before its response", async () => {
    const { engine, worker } = engineWithWorker();
    const controller = new AbortController();
    const fetching = engine.fetch(url, { signal: controller.signal });
    await vi.waitFor(() => {
      expect(worker.sent("fetch")).toHaveLength(1);
    });
    controller.abort(new Error("left the page"));
    expect(worker.sent("fetch-cancel")).toStrictEqual([{ id: 1, kind: "fetch-cancel" }]);
    worker.answer({ id: 1, kind: "unsent", message: "signal is aborted without reason" });
    await expect(fetching).rejects.toThrow("left the page");
  });

  test("lets go of a body no load took", async () => {
    const { engine, worker } = engineWithWorker();
    const controller = new AbortController();
    await answered(engine, worker, kept, { signal: controller.signal });
    expect(worker.sent("fetch-cancel")).toStrictEqual([]);
    controller.abort();
    expect(worker.sent("fetch-cancel")).toHaveLength(1);
  });

  test("lets go of a body past the byte limit, which no load reads", async () => {
    Reflect.set(globalThis, liftedLimitsKey, { maxArrowBytes: 99, maxRows: 10 });
    const { engine, worker } = engineWithWorker();
    const response = await answered(engine, worker, kept);
    await expect(engine.load("positions", response)).rejects.toThrow("is 100 bytes of Arrow");
    expect(worker.sent("fetch-cancel")).toHaveLength(1);
    expect(worker.sent("load")).toStrictEqual([]);
    Reflect.deleteProperty(globalThis, liftedLimitsKey);
  });
});

test("a request on its way when the engine stops ends as one nobody waits for, and says why", async () => {
  const { engine, worker } = engineWithWorker();
  const fetching = engine.fetch(url);
  await vi.waitFor(() => {
    expect(worker.sent("fetch")).toHaveLength(1);
  });
  engine.close("The signed-in user changed.");
  await expect(fetching).rejects.toMatchObject({
    message: "The signed-in user changed.",
    name: "AbortError",
  });
});

test("a response the engine fetched before it stopped is not loaded by the one after", async () => {
  const { engine, worker, workers } = engineWithWorker();
  const response = await answered(engine, worker, kept);
  worker.answer({ kind: "trapped", message: "RuntimeError: unreachable" });
  await expect(engine.load("positions", response)).rejects.toThrow("the engine that fetched it");
  expect(workers.current().sent("load")).toStrictEqual([]);
});
