/* The worker's side of the requests the page has it send. */

import { afterEach, describe, expect, test, vi } from "vite-plus/test";

import type { FetchRequest, FromWorker } from "#engine/messages.ts";
import { WorkerFetches } from "#engine/worker-fetches.ts";

afterEach(() => {
  vi.unstubAllGlobals();
});

const request: FetchRequest = {
  body: null,
  cache: "default",
  credentials: "same-origin",
  headers: [["accept", "application/vnd.apache.arrow.stream"]],
  id: 7,
  integrity: "",
  kind: "fetch",
  method: "GET",
  mode: "cors",
  redirect: "follow",
  url: "https://desk.test/api/positions",
};

/** The worker's requests, answered by `respond`, and what they posted, as it comes. */
function fetchesAnswered(respond: (url: string, init: RequestInit) => Promise<Response>): {
  readonly fetches: WorkerFetches;
  readonly posted: FromWorker[];
  readonly sent: ReturnType<typeof vi.fn<typeof respond>>;
} {
  const sent = vi.fn<typeof respond>(respond);
  vi.stubGlobal("fetch", sent);
  const posted: FromWorker[] = [];
  const fetches = new WorkerFetches((message) => {
    posted.push(message);
  });
  return { fetches, posted, sent };
}

describe(WorkerFetches, () => {
  test("keeps a good response's body for one load to read", async () => {
    const { fetches, posted, sent } = fetchesAnswered(async () =>
      Promise.resolve(new Response("rows", { headers: { "content-length": "4" } })),
    );
    fetches.send(request);
    await vi.waitFor(() => {
      expect(posted).toMatchObject([
        { body: null, id: 7, kind: "fetched", length: 4, status: 200 },
      ]);
    });
    expect(sent.mock.calls[0]?.[1]).toMatchObject({ headers: request.headers, method: "GET" });
    const kept = fetches.take(7);
    await expect(new Response(kept?.body).text()).resolves.toBe("rows");
    expect(fetches.take(7)).toBeNull();
  });

  test("sends back the body of a response that failed", async () => {
    const { fetches, posted } = fetchesAnswered(async () =>
      Promise.resolve(new Response("no", { status: 503 })),
    );
    fetches.send(request);
    await vi.waitFor(() => {
      expect(posted).toMatchObject([
        { body: new TextEncoder().encode("no").buffer, kind: "fetched", status: 503 },
      ]);
    });
    expect(fetches.take(7)).toBeNull();
  });

  test.each(["opaque", "opaqueredirect"])(
    "refuses a response no page can read: %s",
    async (type) => {
      // Neither can be made in a test, which `Response` gives a type of its own.
      const unreadable = Object.defineProperty(new Response(), "type", { value: type });
      const { fetches, posted } = fetchesAnswered(async () => Promise.resolve(unreadable));
      fetches.send(request);
      await vi.waitFor(() => {
        expect(posted).toMatchObject([{ id: 7, kind: "unsent" }]);
      });
    },
  );

  test("says why no response came", async () => {
    const { fetches, posted } = fetchesAnswered(async () =>
      Promise.reject(new TypeError("Failed to fetch")),
    );
    fetches.send(request);
    await vi.waitFor(() => {
      expect(posted).toStrictEqual([{ id: 7, kind: "unsent", message: "Failed to fetch" }]);
    });
  });

  test("cancels a request the page ends, and a load's body with it", async () => {
    const { fetches, posted, sent } = fetchesAnswered(async () =>
      Promise.resolve(new Response("rows")),
    );
    fetches.send(request);
    await vi.waitFor(() => {
      expect(posted).toHaveLength(1);
    });
    const kept = fetches.take(7);
    fetches.cancel(7);
    expect(kept?.signal.aborted).toBe(true);
    expect(sent.mock.calls[0]?.[1].signal?.aborted).toBe(true);
    fetches.send({ ...request, id: 8 });
    await vi.waitFor(() => {
      expect(posted).toHaveLength(2);
    });
    fetches.cancel(8);
    expect(fetches.take(8)).toBeNull();
  });
});
