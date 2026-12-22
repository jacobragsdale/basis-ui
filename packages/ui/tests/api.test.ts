import { afterEach, beforeEach, describe, expect, expectTypeOf, test, vi } from "vite-plus/test";
import { z } from "zod";

import {
  ApiError,
  NetworkError,
  apiFetch,
  arrowResponse,
  arrowStream,
  fieldErrors,
  fieldName,
  httpStatus,
  isApiError,
  isNetworkError,
  pointerPath,
  setTokenSource,
} from "#index.ts";

import { answer, failureOf, firstRequest, json, tokenSource } from "./api-fakes.ts";

beforeEach(() => {
  setTokenSource(tokenSource(null));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const position = z.object({ id: z.string(), quantity: z.number() });

describe("apiFetch", () => {
  test("keeps the request under /api and sends no token for an anonymous user", async () => {
    const stub = answer(json(200, { id: "p1", quantity: 5 }));
    await apiFetch("/positions/p1", { schema: position });
    expect(firstRequest(stub).url).toBe("/api/positions/p1");
    expect(firstRequest(stub).headers.has("authorization")).toBe(false);
  });

  test("attaches the signed-in user's token", async () => {
    setTokenSource(tokenSource("a.b.c"));
    const stub = answer(json(200, { id: "p1", quantity: 5 }));
    await apiFetch("/positions/p1", { schema: position });
    expect(firstRequest(stub).headers.get("authorization")).toBe("Bearer a.b.c");
  });

  test("parses the body by its schema, dropping fields the schema does not know", async () => {
    answer(json(200, { added: "by a newer API", id: "p1", quantity: 5 }));
    const response = await apiFetch("/positions/p1", { schema: position });
    expect(response.data).toEqual({ id: "p1", quantity: 5 });
    expect(response.status).toBe(200);
  });

  test("refuses a body its schema rejects", async () => {
    answer(json(200, { id: "p1", quantity: "five" }));
    await expect(apiFetch("/positions/p1", { schema: position })).rejects.toThrow(z.ZodError);
  });

  test("reads Arrow as bytes when the request asks for it", async () => {
    answer(
      new Response(new Uint8Array([1, 2, 3]), {
        headers: { "content-type": arrowStream },
        status: 200,
      }),
    );
    const response = await apiFetch("/exposures", {
      headers: { accept: arrowStream },
      schema: z.instanceof(Blob),
    });
    expect(response.data).toBeInstanceOf(Blob);
    expect(new Uint8Array(await response.data.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
  });
});

describe("arrowResponse", () => {
  test("asks for Arrow under /api with the user's token, and leaves the body to stream", async () => {
    setTokenSource(tokenSource("token-1"));
    const stub = answer(
      new Response(new Uint8Array([1, 2, 3]), {
        headers: { "content-type": arrowStream },
        status: 200,
      }),
    );
    const response = await arrowResponse("/trades?book=rates");
    const { headers, url } = firstRequest(stub);
    expect(url).toBe("/api/trades?book=rates");
    expect(headers.get("accept")).toBe(arrowStream);
    expect(headers.get("authorization")).toBe("Bearer token-1");
    expect(response.bodyUsed).toBe(false);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([1, 2, 3]));
  });

  test("is sent by the fetch it is given, signed, and still throws a failure as an ApiError", async () => {
    setTokenSource(tokenSource("token-1"));
    const page = answer(json(200, {}));
    const worker = vi
      .fn<(url: string, init: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(new Response("rows"))
      .mockResolvedValueOnce(json(503, { status: 503, title: "Closed", type: "closed" }))
      .mockRejectedValueOnce(new TypeError("Failed to fetch"));
    const load = { fetch: worker, signal: new AbortController().signal };
    await expect((await arrowResponse("/trades", load)).text()).resolves.toBe("rows");
    const [url, init] = worker.mock.calls[0] ?? [];
    expect(url).toBe("/api/trades");
    expect(init?.signal).toBe(load.signal);
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer token-1");
    expect(init).not.toHaveProperty("fetch");
    expect((await failureOf(arrowResponse("/trades", load))).problem.title).toBe("Closed");
    await expect(arrowResponse("/trades", load)).rejects.toSatisfy(isNetworkError);
    expect(page).not.toHaveBeenCalled();
  });

  test("throws a failure's problem details as an ApiError", async () => {
    answer(
      json(
        404,
        { status: 404, title: "No such book", type: "not-found" },
        "application/problem+json",
      ),
    );
    const error = await failureOf(arrowResponse("/trades"));
    expect(error.status).toBe(404);
    expect(error.problem.title).toBe("No such book");
  });
});

describe("apiFetch's failures", () => {
  test("throws problem details as an ApiError", async () => {
    answer(
      json(
        404,
        { status: 404, title: "No such position", type: "https://example.com/not-found" },
        "application/problem+json",
      ),
    );
    const error = await failureOf(apiFetch("/positions/x"));
    expect(error.status).toBe(404);
    expect(error.problem.title).toBe("No such position");
    expect(error.message).toBe("No such position");
  });

  test("turns a response that is not problem details into one", async () => {
    answer(new Response("<html>Bad gateway</html>", { status: 502, statusText: "Bad Gateway" }));
    const error = await failureOf(apiFetch("/positions"));
    expect(error.problem).toEqual({ status: 502, type: "about:blank" });
  });

  test("reads a 422's field errors", async () => {
    answer(
      json(
        422,
        {
          errors: [
            { detail: "Must be positive", pointer: "#/legs/0/price" },
            { detail: "Must be a business day", pointer: "#/trade_date" },
            { detail: "Must be positive", pointer: "#/legs/0/price" },
            { detail: "Unknown account", parameter: "account" },
            { detail: "The body is empty", pointer: "#" },
          ],
          status: 422,
          title: "The request is not valid",
        },
        "application/problem+json",
      ),
    );
    const error = await failureOf(apiFetch("/orders", { method: "POST" }));
    expect(Object.fromEntries(fieldErrors(error.problem))).toEqual({
      "": ["The body is empty"],
      account: ["Unknown account"],
      "legs[0].price": ["Must be positive", "Must be positive"],
      trade_date: ["Must be a business day"],
    });
  });
});

test.each([
  [[], ""],
  [["price"], "price"],
  [["legs", 0, "price"], "legs[0].price"],
  [["matrix", 2, 3], "matrix[2][3]"],
  [[0, "name"], "[0].name"],
] as const)("fieldName(%o) is %s, as TanStack Form names it", (path, name) => {
  expect(fieldName(path)).toBe(name);
});

test("fieldErrors ignores an errors member of another shape", () => {
  expect(fieldErrors({ errors: ["not", "fields"], type: "about:blank" }).size).toBe(0);
  expect(fieldErrors({ type: "about:blank" }).size).toBe(0);
});

test("a 422 whose pointer is not percent-encoded as it should be names the whole request", () => {
  const problem = {
    errors: [{ detail: "Too large", pointer: "#/discount%" }],
    status: 422,
    title: "The request is not valid",
    type: "about:blank",
  };
  expect(Object.fromEntries(fieldErrors(problem))).toEqual({ "": ["Too large"] });
});

describe("isApiError", () => {
  const conflict = new ApiError(409, { status: 409, type: "stale-trade" }, "The trade has changed");

  test("narrows to an ApiError, of any status without one", () => {
    expect(isApiError(conflict)).toBe(true);
    expect(isApiError(new NetworkError("offline"))).toBe(false);
    expect(isApiError(null)).toBe(false);
  });

  test("given a status, is an ApiError of that status alone", () => {
    expect(isApiError(conflict, httpStatus.conflict)).toBe(true);
    expect(isApiError(conflict, httpStatus.unprocessableContent)).toBe(false);
    expect(isApiError(new NetworkError("offline"), httpStatus.conflict)).toBe(false);
  });

  test("types the status it was given, which httpStatus names", () => {
    const error: unknown = conflict;
    if (isApiError(error, httpStatus.conflict)) {
      expectTypeOf(error.status).toEqualTypeOf<409>();
      expectTypeOf(error.problem.detail).toEqualTypeOf<string | null | undefined>();
    }
    if (isApiError(error)) {
      expectTypeOf(error.status).toEqualTypeOf<number>();
    }
    expect(httpStatus.conflict).toBe(409);
  });
});

describe("pointerPath", () => {
  test.each([
    ["#", []],
    ["#/legs/0/price", ["legs", 0, "price"]],
    ["#/a~1b/c~0d", ["a/b", "c~d"]],
    ["#/%20space", [" space"]],
    ["#/007", ["007"]],
    ["/legs/0", undefined],
    ["#legs", undefined],
    ["#/discount%", undefined],
    ["#/%E0%A4%A", undefined],
  ] as const)("%s names %o", (pointer, path) => {
    expect(pointerPath(pointer)).toEqual(path);
  });
});
