/* `mockApi`: the API, as MSW answers it in a test, by its service worker in Chromium and its Node server in a Node
 * DOM, so one test runs in either. MSW holds one handler of its own, which logs each request to `/api`, its body read
 * before it is answered, so that "the button sends X" is one assertion once the page has its answer; then asks the
 * test's handlers, the latest added first; and answers a request to `/api` that none takes with a `501` problem, and
 * fails the test it was made in, rather than letting it reach a server that is not there. */

import { HttpResponse, getResponse, http, passthrough } from "msw";
import type { RequestHandler } from "msw";
import type { setupServer as nodeServer } from "msw/node";
import { afterEach } from "vite-plus/test";

import { apiPrefix } from "#api/fetch.ts";

/** A request the app made to the API, as the log holds it: its method, its path without `/api`, as a fixture writes
 * it, its query, each key with its values in the URL's order, and its body, parsed as JSON where it is JSON, as text
 * otherwise, and `undefined` when it has none. */
interface ApiRequest {
  readonly method: string;
  readonly path: string;
  readonly query: Readonly<Record<string, readonly string[]>>;
  readonly body: unknown;
}

/** The API, as MSW answers it for a test: `use` adds a test's own handlers, before those already there, `reset` drops
 * them and empties `requests`, `close` stops it. `requests` lists each request to `/api` since the last `reset`, in
 * the order they were made. */
interface MockApi {
  readonly use: (...handlers: RequestHandler[]) => void;
  readonly reset: () => void;
  readonly close: () => Promise<void>;
  readonly requests: readonly ApiRequest[];
}

/** What answers and what was asked: the handlers `mockApi` was given, those a test added, the log, and each request to
 * `/api` no handler took since the last test ended. */
interface Answering {
  readonly initial: readonly RequestHandler[];
  readonly added: RequestHandler[];
  readonly requests: ApiRequest[];
  readonly unhandled: string[];
}

/** The status `mockApi` answers a request with when no handler takes it: the request is fine, the test lacks it. */
const notImplemented = 501;

/** The path of a request to the API without `/api`, or `undefined` for a request elsewhere, such as a module. */
function apiPath(request: Request): string | undefined {
  const { pathname } = new URL(request.url);
  return pathname.startsWith(`${apiPrefix}/`) ? pathname.slice(apiPrefix.length) : undefined;
}

/** A request's body as the log holds it, read from a clone: its JSON, else its text, else `undefined`. */
async function bodyOf(request: Request): Promise<unknown> {
  const text = await request
    .clone()
    .text()
    .catch(() => "");
  if (text === "") {
    return undefined;
  }
  try {
    const parsed: unknown = JSON.parse(text);
    return parsed;
  } catch {
    return text;
  }
}

/** Each query key with its values, in the URL's order. */
function queryOf(request: Request): Readonly<Record<string, readonly string[]>> {
  const { searchParams } = new URL(request.url);
  const keys = [...new Set(searchParams.keys())];
  return Object.fromEntries(keys.map((key) => [key, searchParams.getAll(key)]));
}

/** The answer to a request to `/api` that no handler takes: a problem naming it, after it is kept to fail the test. */
function unhandledAnswer(answering: Answering, request: Request): Response {
  const { pathname, search } = new URL(request.url);
  const asked = `${request.method} ${pathname}${search}`;
  answering.unhandled.push(asked);
  const problem = {
    detail: `No handler of mockApi answers ${asked}.`,
    status: notImplemented,
    title: "No handler answers this request",
    type: "mock-missing",
  };
  return HttpResponse.json(problem, {
    headers: { "content-type": "application/problem+json" },
    status: notImplemented,
  });
}

/** MSW's one handler: logs a request to `/api`, then answers with the first handler that takes it, the test's own
 * before those `mockApi` was given; a request elsewhere that none takes goes on to the server. */
function dispatcher(answering: Answering): RequestHandler {
  return http.all("*", async ({ request }) => {
    const path = apiPath(request);
    if (path !== undefined) {
      const body = await bodyOf(request);
      answering.requests.push({ body, method: request.method, path, query: queryOf(request) });
    }
    const response = await getResponse([...answering.added, ...answering.initial], request);
    if (response !== undefined) {
      return response;
    }
    return path === undefined ? passthrough() : unhandledAnswer(answering, request);
  });
}

/** The line a test fails with when a request to `/api` had no handler. */
function unhandledLine(unhandled: readonly string[]): string {
  const listed = [...new Set(unhandled)].join(", ");
  return `ERROR mockApi has no handler for ${listed}, so it was answered ${String(notImplemented)}: answer each request the test makes, with mockApi(handler) or api.use(handler), such as the generated client's get<Operation>MockHandler from #api/mocks.ts.`;
}

/** Fails the test that made a request to `/api` no handler took, once it ends. A test file that starts `mockApi`
 * outside its tests, as it should, has this check after each of them. */
function failUnhandled(answering: Answering): void {
  try {
    afterEach(() => {
      const unhandled = answering.unhandled.splice(0);
      if (unhandled.length > 0) {
        throw new Error(unhandledLine(unhandled));
      }
    });
  } catch {
    // Started inside a test, where no hook can be added: the 501 is the test's to see.
  }
}

/** The `MockApi` over what answers, `close` stopping MSW's worker or server. */
function mockApiOver(answering: Answering, close: () => Promise<void>): MockApi {
  failUnhandled(answering);
  return {
    close,
    get requests(): readonly ApiRequest[] {
      return answering.requests;
    },
    reset: () => {
      answering.added.length = 0;
      answering.requests.length = 0;
    },
    use: (...more) => {
      answering.added.unshift(...more);
    },
  };
}

/** What `msw/node` exports that `nodeMocks` uses. */
interface NodeModule {
  readonly setupServer: typeof nodeServer;
}

function isNodeModule(loaded: unknown): loaded is NodeModule {
  return typeof loaded === "object" && loaded !== null && "setupServer" in loaded;
}

/** MSW's Node server, which answers in a Node DOM. Its module name is held in a variable so that a browser run, which
 * never calls this, does not try to bundle a module made for Node. */
async function nodeMocks(answering: Answering): Promise<MockApi> {
  const nodeModule = "msw/node";
  // oxlint-disable-next-line eslint/no-inline-comments -- Vite reads @vite-ignore only inside the import(); it keeps a browser run from trying to bundle a module made for Node.
  const loaded: unknown = await import(/* @vite-ignore */ nodeModule);
  if (!isNodeModule(loaded)) {
    throw new Error(
      "ERROR msw/node did not load: install msw, which @basis/ui depends on, and run vp install.",
    );
  }
  const server = loaded.setupServer(dispatcher(answering));
  server.listen({ onUnhandledFrame: "bypass" });
  return mockApiOver(answering, async () => {
    server.close();
    await Promise.resolve();
  });
}

/** MSW's service worker, which answers in Chromium. */
async function browserMocks(answering: Answering): Promise<MockApi> {
  const { setupWorker } = await import("msw/browser");
  const worker = setupWorker(dispatcher(answering));
  await worker.start({ onUnhandledFrame: "bypass", quiet: true });
  return mockApiOver(answering, async () => {
    await worker.stop();
  });
}

/** The API, answered by `handlers` (such as the generated client's mocks) in whichever run the test is in: MSW's
 * service worker in Chromium, its Node server in a Node DOM. Start it once per file, outside the tests, and `reset` it
 * after each test; `use` adds a test's own handlers, before the file's. `requests` lists what the app sent to `/api`,
 * each body read before it was answered, so a test asserts what a button sent once the page shows the answer. A
 * request to `/api` that no handler takes is answered `501`, and the test it was made in fails, with an `ERROR` line
 * naming it.
 * @use For every test of a page that calls the API. A test of a component alone needs none.
 * @see renderApp, fixtureBody, MockApi
 * @example
 * ```ts
 * import { mockApi, renderApp, screen, userEvent } from "@basis/ui/testing";
 * import { http, HttpResponse } from "msw";
 * import { afterAll, afterEach, expect, test } from "vite-plus/test";
 *
 * import { getListTradesMockHandler } from "#api/mocks.ts";
 * import { routeTree } from "#routes.ts";
 *
 * const api = await mockApi(getListTradesMockHandler([{ trade_id: 1001, desk: "Rates" }]));
 * afterEach(() => {
 *   api.reset();
 * });
 * afterAll(async () => {
 *   await api.close();
 * });
 *
 * test("cancelling a trade sends its id, and shows the API's refusal", async () => {
 *   // A test's own answer, before the file's: a 409 with problem details.
 *   api.use(
 *     http.post("/api/trades/:tradeId/cancel", () =>
 *       HttpResponse.json({ type: "stale-version", detail: "The trade has settled." }, { status: 409 }),
 *     ),
 *   );
 *   renderApp(routeTree, "/trades");
 *   await userEvent.click(await screen.findByRole("button", { name: "Cancel trade 1001" }));
 *   expect(await screen.findByText("The trade has settled.")).toBeTruthy();
 *   expect(api.requests).toContainEqual({ body: undefined, method: "POST", path: "/trades/1001/cancel", query: {} });
 * });
 * ``` */
async function mockApi(...handlers: RequestHandler[]): Promise<MockApi> {
  const answering: Answering = { added: [], initial: handlers, requests: [], unhandled: [] };
  return "serviceWorker" in navigator ? browserMocks(answering) : nodeMocks(answering);
}

export { mockApi };
export type { ApiRequest, MockApi };
