import { ApiError, apiFetch } from "#api/fetch.ts";
import { orvalOptions } from "#preset/orval-options.ts";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("apiFetch binary Blob support", () => {
  test("returns a Blob when Accept asks for application/zip", async () => {
    const bytes = new Uint8Array([0x50, 0x4b, 0x03, 0x04]);
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(bytes, { headers: { "content-type": "application/zip" }, status: 200 }),
    );
    const result = await apiFetch<{ readonly data: Blob; readonly status: number }>(
      "/v2/packages/contoso/demo/export/cowork",
      { headers: { Accept: "application/zip" } },
    );
    expect(result.status).toBe(200);
    expect(result.data).toBeInstanceOf(Blob);
    expect(new Uint8Array(await result.data.arrayBuffer())).toStrictEqual(bytes);
  });

  test("still parses RFC 9457 ProblemDetails JSON when a binary download fails", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json(
        { status: 404, title: "Package not found", type: "not-found" },
        {
          headers: { "content-type": "application/problem+json" },
          status: 404,
        },
      ),
    );
    await expect(
      apiFetch("/v2/packages/contoso/missing/export/cowork", {
        headers: { Accept: "application/zip" },
      }),
    ).rejects.toThrow(ApiError);
  });

  test("returns plain text when Accept is text/plain", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("hello world", {
        headers: { "content-type": "text/plain; charset=utf-8" },
        status: 200,
      }),
    );
    const result = await apiFetch<{ readonly data: string }>("/v2/plain", {
      headers: { Accept: "text/plain" },
    });
    expect(result.data).toBe("hello world");
  });
});

describe("orvalOptions binaryOperations", () => {
  test("adds Accept headers for zip, octet-stream, and arrow operations", () => {
    const root = mkdtempSync(path.join(tmpdir(), "basis-orval-bin-"));
    try {
      writeFileSync(
        path.join(root, "openapi.json"),
        JSON.stringify({
          openapi: "3.1.0",
          paths: {
            "/v2/export": {
              get: {
                operationId: "exportZip",
                responses: {
                  "200": {
                    content: {
                      "application/zip": { schema: { format: "binary", type: "string" } },
                    },
                  },
                },
              },
            },
            "/v2/file": {
              get: {
                operationId: "getFile",
                responses: {
                  "200": {
                    content: {
                      "application/octet-stream": { schema: { format: "binary", type: "string" } },
                    },
                  },
                },
              },
            },
            "/v2/json": {
              get: {
                operationId: "getJson",
                responses: {
                  "200": { content: { "application/json": { schema: { type: "object" } } } },
                },
              },
            },
          },
        }),
      );
      const opts = orvalOptions(root, path.join(root, "out"));
      const ops = typeof opts.output === "object" ? opts.output.override?.operations : undefined;
      expect(ops?.["exportZip"]).toStrictEqual({
        contentType: { include: ["application/zip", "application/problem+json"] },
        requestOptions: { headers: { Accept: "application/zip" } },
      });
      expect(ops?.["getFile"]).toStrictEqual({
        contentType: { include: ["application/octet-stream", "application/problem+json"] },
        requestOptions: { headers: { Accept: "application/octet-stream" } },
      });
      expect(ops?.["getJson"]).toBeUndefined();
    } finally {
      rmSync(root, { force: true, recursive: true });
    }
  });
});
