/* What `windowsSignIn` makes of an endpoint's answer that holds no token, an empty or garbled JSON body among them, and
 * of a browser whose local storage refuses the token: a clear refusal, and a sign-in kept for the page's life. The
 * rest of the adapter is tested in windows-sign-in.test.ts. */

import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import { windowsSignIn } from "#index.ts";

import type { Fetch } from "./api-fakes.ts";

const tokenUrl = "https://sign-in.example.com/token";
const now = Date.UTC(2026, 10, 13, 12);

function base64Url(value: unknown): string {
  return btoa(JSON.stringify(value)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

/** A JWT for a trader, good for an hour, its signature a stand-in, since the adapter never verifies one. */
const token = `${base64Url({ alg: "RS256", typ: "JWT" })}.${base64Url({ exp: now / 1000 + 3600, sub: "a.trader" })}.signature`;

/** An endpoint that answers every sign-in with `answer`, and counts them. */
function endpoint(answer: () => Response): { readonly fetch: Fetch; readonly calls: () => number } {
  const fake = vi.fn<Fetch>(async () => Promise.resolve(answer()));
  return { calls: () => fake.mock.calls.length, fetch: fake };
}

/** Local storage as a map, whose `setItem` throws when `full`, as a full or refused one does. */
function storageOf(full: boolean): Pick<Storage, "getItem" | "removeItem" | "setItem"> {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    removeItem: (key) => {
      items.delete(key);
    },
    setItem: (key, value) => {
      if (full) {
        throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
      }
      items.set(key, value);
    },
  };
}

function asJson(body: string): () => Response {
  return () => new Response(body, { headers: { "content-type": "application/json" } });
}

beforeEach(() => {
  vi.useFakeTimers({ now, toFake: ["Date"] });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("windowsSignIn, given an answer that holds no token", () => {
  test.each([
    ["an empty JSON answer", asJson("")],
    [
      "a JSON answer that does not parse, as a proxy's error page",
      asJson("<html>Bad gateway</html>"),
    ],
    ["an empty JSON string", asJson('""')],
  ])(
    "refuses %s as one that holds no token, not with the parser's error",
    async (_name, answer) => {
      const signIn = windowsSignIn({
        fetch: endpoint(answer).fetch,
        storage: storageOf(false),
        tokenUrl,
      });
      await expect(signIn.currentUser()).rejects.toThrow(
        `The sign-in endpoint ${tokenUrl} answered no token`,
      );
    },
  );
});

describe("windowsSignIn, where local storage refuses the token", () => {
  test("keeps it for the page's life, asking the endpoint once", async () => {
    const { fetch, calls } = endpoint(() => new Response(token));
    const signIn = windowsSignIn({ fetch, storage: storageOf(true), tokenUrl });
    expect(await signIn.currentUser()).toHaveProperty("id", "a.trader");
    expect(await signIn.token()).toBe(token);
    expect(calls()).toBe(1);
  });
});
