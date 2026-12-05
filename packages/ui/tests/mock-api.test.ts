// @vitest-environment happy-dom
/* `mockApi` in the Node DOM: its log of what the app sent to `/api`, complete once the answer is, and emptied by
 * `reset`; a test's handlers before the ones it was started with; and a request to `/api` no handler takes, answered
 * 501 at once and failing the test that made it, though the file resets it after each test, as the README's does. */

import { http, HttpResponse } from "msw";
import { afterAll, afterEach, describe, expect, test } from "vite-plus/test";

import { apiFetch, isApiError } from "#api/fetch.ts";
import { mockApi } from "#testing/mock-api.ts";

const api = await mockApi(
  http.post("*/api/trades", () => HttpResponse.json({ trade_id: 7 }, { status: 201 })),
  http.get("*/api/trades", () => HttpResponse.json(["given"])),
);

afterAll(async () => {
  await api.close();
});

/** What the test that failed failed with, as the test after it reads it. */
const failures: string[] = [];

/** The data the API answers `GET /api/PATH` with. */
async function dataOf(path: string): Promise<unknown> {
  const { data } = await apiFetch<{ readonly data: unknown }>(path);
  return data;
}

describe(mockApi, () => {
  test("logs each request to /api: its method, path without /api, query and parsed body", async () => {
    api.reset();
    await apiFetch("/trades?book=Credit&book=Rates&desk=US");
    await apiFetch("/trades", {
      body: JSON.stringify({ face: 5_000_000, side: "Buy" }),
      headers: { "content-type": "application/json" },
      method: "POST",
    });
    await apiFetch("/trades", { body: "face=5", method: "POST" });
    expect(api.requests).toStrictEqual([
      {
        body: undefined,
        method: "GET",
        path: "/trades",
        query: { book: ["Credit", "Rates"], desk: ["US"] },
      },
      { body: { face: 5_000_000, side: "Buy" }, method: "POST", path: "/trades", query: {} },
      { body: "face=5", method: "POST", path: "/trades", query: {} },
    ]);
  });

  test("answers with a test's own handlers before those it was started with", async () => {
    api.reset();
    api.use(http.get("*/api/trades", () => HttpResponse.json(["the test's own"])));
    expect(await dataOf("/trades")).toStrictEqual(["the test's own"]);
  });

  test("reset empties the log, and drops the handlers a test added", async () => {
    api.use(http.get("*/api/trades", () => HttpResponse.json(["the test's own"])));
    await apiFetch("/trades");
    api.reset();
    expect(api.requests).toStrictEqual([]);
    expect(await dataOf("/trades")).toStrictEqual(["given"]);
    expect(api.requests).toStrictEqual([
      { body: undefined, method: "GET", path: "/trades", query: {} },
    ]);
  });

  test.fails("fails the test that made a request to /api no handler takes", async ({
    onTestFailed,
  }) => {
    onTestFailed(({ task }) => {
      failures.push(...(task.result?.errors ?? []).map(({ message }) => message));
    });
    const failed = await apiFetch("/positions?desk=US").catch((error: unknown) => error);
    expect(isApiError(failed) && failed.status).toBe(501);
  });

  test("its line names the request and the fix", () => {
    expect(failures).toStrictEqual([
      "ERROR mockApi has no handler for GET /api/positions?desk=US, so it was answered 501: answer each request the test makes, with mockApi(handler) or api.use(handler), such as the generated client's get<Operation>MockHandler from #api/mocks.ts.",
    ]);
  });
});

/* The README's file resets `mockApi` in an `afterEach` of its own, which Vitest runs before the check `mockApi` added,
 * as it runs a hook added later, or in a describe, first. So `reset` leaves the requests no handler took for the
 * check: were it to drop them, no test of such a file would fail on one. */
describe("a file that resets mockApi after each test", () => {
  afterEach(() => {
    api.reset();
  });

  /** What the test that failed failed with. */
  const resetFailures: string[] = [];

  test.fails("still fails the test that made a request to /api no handler takes", async ({
    onTestFailed,
  }) => {
    onTestFailed(({ task }) => {
      resetFailures.push(...(task.result?.errors ?? []).map(({ message }) => message));
    });
    const failed = await apiFetch("/curves").catch((error: unknown) => error);
    expect(isApiError(failed) && failed.status).toBe(501);
  });

  test("with the line that names the request", () => {
    expect(resetFailures).toStrictEqual([
      "ERROR mockApi has no handler for GET /api/curves, so it was answered 501: answer each request the test makes, with mockApi(handler) or api.use(handler), such as the generated client's get<Operation>MockHandler from #api/mocks.ts.",
    ]);
  });
});
