/* An API's server-sent events: opened as every other call is, read however the bytes are cut, and closed when the loop is
 * left. */

import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import { apiEvents, isNetworkError, setTokenSource } from "#index.ts";
import type { ServerEvent } from "#index.ts";

import { answer, failureOf, firstRequest, json, tokenSource } from "./api-fakes.ts";

beforeEach(() => {
  setTokenSource(tokenSource("token-1"));
});

afterEach(() => {
  setTokenSource(tokenSource(null));
  vi.unstubAllGlobals();
});

/** A response whose body sends `text` in pieces of `size` bytes, then ends, or breaks when `cut`. */
function streamOf(
  text: string,
  { cut = false, size = 1024 }: { readonly cut?: boolean; readonly size?: number } = {},
): Response {
  const bytes = new TextEncoder().encode(text);
  let at = 0;
  return eventStream({
    pull: (controller) => {
      if (at < bytes.length) {
        controller.enqueue(bytes.slice(at, at + size));
        at += size;
      } else if (cut) {
        controller.error(new TypeError("network error"));
      } else {
        controller.close();
      }
    },
  });
}

function eventStream(source: UnderlyingDefaultSource<Uint8Array<ArrayBuffer>>): Response {
  return new Response(new ReadableStream(source), {
    headers: { "content-type": "text/event-stream; charset=utf-8" },
  });
}

async function all(events: AsyncIterable<ServerEvent>): Promise<readonly ServerEvent[]> {
  return Array.fromAsync(events);
}

test("asks for events under /api with the user's token", async () => {
  const stub = answer(streamOf("data: 1\n\n"));
  expect(await all(apiEvents("/changes?book=rates"))).toEqual([{ data: "1", event: "message" }]);
  const { headers, url } = firstRequest(stub);
  expect(url).toBe("/api/changes?book=rates");
  expect(headers.get("accept")).toBe("text/event-stream");
  expect(headers.get("authorization")).toBe("Bearer token-1");
});

test.each([1, 2, 7, 1024])("reads the same events from pieces of %d bytes", async (size) => {
  const text =
    ': open\n\nevent: trade\ndata: {"note": "a: b"}\n\nevent:book\r\ndata: Zürich\r\ndata:\r\ndata:  €\r\nid: 7\r\n\r\nevent: empty\n\ndata: unfinished';
  answer(streamOf(text, { size }));
  expect(await all(apiEvents("/changes"))).toEqual([
    { data: '{"note": "a: b"}', event: "trade" },
    { data: "Zürich\n\n €", event: "book" },
  ]);
});

test("throws a stream it cannot open as an ApiError with its problem details", async () => {
  answer(json(404, { status: 404, title: "No such book", type: "not-found" }));
  const error = await failureOf(all(apiEvents("/changes")));
  expect([error.status, error.problem.title]).toEqual([404, "No such book"]);
});

test("refuses an answer that is no event stream", async () => {
  answer(json(200, []));
  await expect(all(apiEvents("/changes"))).rejects.toThrow(
    "ERROR /changes answered application/json, which holds no events",
  );
});

test("throws a stream cut off once open as a NetworkError, after the events that came", async () => {
  answer(streamOf("data: 1\n\n", { cut: true }));
  const seen: string[] = [];
  const read = async (): Promise<void> => {
    for await (const { data } of apiEvents("/changes")) {
      seen.push(data);
    }
  };
  await expect(read()).rejects.toSatisfy(isNetworkError);
  expect(seen).toEqual(["1"]);
});

test("closes the stream when the loop is left", async () => {
  const closed = vi.fn<() => void>();
  answer(
    eventStream({
      cancel: closed,
      start: (controller) => {
        controller.enqueue(new TextEncoder().encode("data: 1\n\n"));
      },
    }),
  );
  for await (const { data } of apiEvents("/changes")) {
    expect(data).toBe("1");
    break;
  }
  await vi.waitFor(() => {
    expect(closed).toHaveBeenCalledOnce();
  });
});
