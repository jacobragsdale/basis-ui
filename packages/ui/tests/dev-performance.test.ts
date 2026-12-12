/* Dev-server performance safeguards in `@basis/ui/preset` and `@basis/ui/fixtures`:
 * - `uiOptimizeDepsPlugin` pre-bundles `@basis/ui` and imported runtime subpaths in `vp dev`;
 * - `devCompressPlugin` compresses JS/JSON/WASM responses over 1 KB with brotli or gzip;
 * - `fixtureHandlers` loads deferred fixture records on demand (cached) and lazily loads generated MSW handlers only on
 *   fallback. */

import { once } from "node:events";
import { createReadStream, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { IncomingMessage, get } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { buffer } from "node:stream/consumers";
import { brotliDecompressSync, gunzipSync } from "node:zlib";

import { HttpResponse, getResponse, http } from "msw";
import { createServer, resolveConfig } from "vite-plus";
import { afterAll, beforeAll, describe, expect, test, vi } from "vite-plus/test";

import type { DeferredFixture } from "#fixtures/deferred.ts";
import { fixtureHandlers } from "#fixtures/handlers.ts";
import type { FixtureRecord } from "#fixtures/record.ts";
import { devCompressPlugin, isCompressibleType } from "#preset/dev-compress.ts";
import { uiOptimizeDepsPlugin, uiOptimizedEntries } from "#preset/ui-optimize.ts";

vi.setConfig({ testTimeout: 60_000 });

describe("deferred fixtures and lazy generated handlers", () => {
  const fullRecord: FixtureRecord = {
    format: "basis-ui-fixture/1",
    operation_id: "overview",
    recorded_at: "2026-11-06T14:30:00Z",
    request: { method: "GET", path: "/overview" },
    response: {
      body: { desks: 3 },
      media_type: "application/json",
      status: 200,
    },
  };

  const deferred: readonly DeferredFixture[] = [
    {
      file: "fixtures/overview.json",
      request: { method: "GET", path: "/overview" },
      source: "fixture",
    },
  ];

  test("loads a deferred fixture's JSON on demand, caches it, and never imports generated handlers when matched", async () => {
    const reads: string[] = [];
    const loadGenerated = vi.fn(async () =>
      Promise.resolve([http.get("*/api/fallback", () => HttpResponse.json({ generated: true }))]),
    );
    const handlers = fixtureHandlers({
      bodyFiles: async (file) => {
        reads.push(file);
        return Promise.resolve(Response.json(fullRecord));
      },
      fixtures: deferred,
      generated: loadGenerated,
      records: [],
    });

    const first = await getResponse(handlers, new Request("http://localhost/api/overview"));
    const second = await getResponse(handlers, new Request("http://localhost/api/overview"));
    expect(await first?.json()).toStrictEqual({ desks: 3 });
    expect(await second?.json()).toStrictEqual({ desks: 3 });
    expect(reads).toStrictEqual(["fixtures/overview.json"]);
    expect(loadGenerated).not.toHaveBeenCalled();

    const fallback = await getResponse(handlers, new Request("http://localhost/api/fallback"));
    const fallbackAgain = await getResponse(handlers, new Request("http://localhost/api/fallback"));
    expect(await fallback?.json()).toStrictEqual({ generated: true });
    expect(await fallbackAgain?.json()).toStrictEqual({ generated: true });
    expect(loadGenerated).toHaveBeenCalledTimes(1);
  });

  test("does not invoke lazy generated handlers for unmatched Arrow requests", async () => {
    const loadGenerated = vi.fn(async () => Promise.resolve([]));
    const handlers = fixtureHandlers({
      fixtures: [],
      generated: loadGenerated,
      records: [],
    });
    const response = await getResponse(
      handlers,
      new Request("http://localhost/api/trades", {
        headers: { accept: "application/vnd.apache.arrow.stream" },
      }),
    );
    expect(response?.status).toBe(501);
    expect(loadGenerated).not.toHaveBeenCalled();
  });
});

describe(uiOptimizeDepsPlugin, () => {
  const root = mkdtempSync(path.join(tmpdir(), "basis-ui-opt-"));

  beforeAll(() => {
    mkdirSync(path.join(root, "node_modules/@basis/ui"), { recursive: true });
    writeFileSync(
      path.join(root, "node_modules/@basis/ui/package.json"),
      JSON.stringify({ name: "@basis/ui", version: "0.1.0" }),
    );
    mkdirSync(path.join(root, "src"), { recursive: true });
    writeFileSync(
      path.join(root, "src/app.tsx"),
      [
        'import { Button } from "@basis/ui";',
        'import { formatDate } from "@basis/ui/dates";',
        'import "@basis/ui/styles.css";',
        "export { Button, formatDate };",
      ].join("\n"),
    );
  });

  afterAll(() => {
    rmSync(root, { force: true, recursive: true });
  });

  test("includes @basis/ui and imported runtime subpaths in vp dev, skipping unused subpaths and vp test", async () => {
    expect(uiOptimizedEntries(root)).toStrictEqual(["@basis/ui", "@basis/ui/dates"]);
    const dev = await resolveConfig(
      {
        configFile: false,
        logLevel: "silent",
        mode: "development",
        plugins: [uiOptimizeDepsPlugin()],
        root,
      },
      "serve",
    );
    expect(dev.optimizeDeps.include).toStrictEqual(["@basis/ui", "@basis/ui/dates"]);

    const tested = await resolveConfig(
      {
        configFile: false,
        logLevel: "silent",
        mode: "test",
        plugins: [uiOptimizeDepsPlugin()],
        root,
      },
      "serve",
    );
    expect(tested.optimizeDeps.include).toStrictEqual([]);
  });
});

/** Fetches `url` with `headers` and returns its status, headers and raw body bytes. */
async function rawGet(
  url: string,
  headers: Readonly<Record<string, string>> = {},
): Promise<{
  readonly body: Buffer;
  readonly headers: IncomingMessage["headers"];
  readonly status: number | undefined;
}> {
  const answered: unknown[] = await once(get(url, { headers }), "response");
  const [response] = answered;
  if (!(response instanceof IncomingMessage)) {
    throw new TypeError(`GET ${url} gave no response.`);
  }
  return {
    body: await buffer(response),
    headers: response.headers,
    status: response.statusCode,
  };
}

describe(devCompressPlugin, () => {
  test("recognizes compressible MIME types and skips SSE and binaries", () => {
    expect(isCompressibleType("application/javascript; charset=utf-8")).toBe(true);
    expect(isCompressibleType("application/wasm")).toBe(true);
    expect(isCompressibleType("application/vnd.apache.arrow.stream")).toBe(true);
    expect(isCompressibleType("image/svg+xml")).toBe(true);
    expect(isCompressibleType("text/event-stream")).toBe(false);
    expect(isCompressibleType("image/png")).toBe(false);
  });

  test("compresses large JS/JSON responses with br or gzip and leaves tiny or SSE responses raw", async () => {
    const bigPayload = `export const data = ${JSON.stringify("basis-ui ".repeat(400))};\n`;
    const tinyPayload = "ok";
    const root = mkdtempSync(path.join(tmpdir(), "basis-dev-compress-"));
    const wasmFile = path.join(root, "engine.wasm");
    const wasmBytes = Buffer.alloc(1024 * 1024, 0x41);
    writeFileSync(wasmFile, wasmBytes);
    const server = await createServer({
      configFile: false,
      logLevel: "silent",
      optimizeDeps: { noDiscovery: true },
      plugins: [
        devCompressPlugin(),
        {
          configureServer(dev): void {
            dev.middlewares.use("/big.js", (_req, res) => {
              res.writeHead(200, { "content-type": "application/javascript" });
              res.end(bigPayload);
            });
            dev.middlewares.use("/engine.wasm", (_req, res) => {
              res.writeHead(200, {
                "content-length": String(wasmBytes.byteLength),
                "content-type": "application/wasm",
              });
              createReadStream(wasmFile).pipe(res);
            });
            dev.middlewares.use("/tiny.txt", (_req, res) => {
              res.writeHead(200, { "content-type": "text/plain" });
              res.end(tinyPayload);
            });
            dev.middlewares.use("/events", (_req, res) => {
              res.writeHead(200, { "content-type": "text/event-stream" });
              res.end(`data: ${"event ".repeat(300)}\n\n`);
            });
          },
          name: "test:routes",
        },
      ],
      root,
    });
    try {
      await server.listen();
      const [address = ""] = server.resolvedUrls?.local ?? [];

      const br = await rawGet(`${address}big.js`, { "accept-encoding": "gzip, br" });
      expect(br.headers["content-encoding"]).toBe("br");
      expect(br.headers.vary).toContain("Accept-Encoding");
      expect(br.body.byteLength).toBeLessThan(Buffer.byteLength(bigPayload));
      expect(brotliDecompressSync(br.body).toString("utf8")).toBe(bigPayload);

      const wasm = await rawGet(`${address}engine.wasm`, { "accept-encoding": "gzip, br" });
      expect(wasm.headers["content-encoding"]).toBe("br");
      expect(wasm.body.byteLength).toBeLessThan(wasmBytes.byteLength);
      expect(brotliDecompressSync(wasm.body)).toStrictEqual(wasmBytes);

      const gz = await rawGet(`${address}big.js`, { "accept-encoding": "gzip" });
      expect(gz.headers["content-encoding"]).toBe("gzip");
      expect(gunzipSync(gz.body).toString("utf8")).toBe(bigPayload);

      const preferred = await rawGet(`${address}big.js`, { "accept-encoding": "br;q=0.3, gzip" });
      expect(preferred.headers["content-encoding"]).toBe("gzip");
      const plain = await rawGet(`${address}big.js`, { "accept-encoding": "br;q=0, gzip;q=0" });
      expect(plain.headers["content-encoding"]).toBeUndefined();
      expect(plain.body.toString("utf8")).toBe(bigPayload);

      const tiny = await rawGet(`${address}tiny.txt`, { "accept-encoding": "gzip, br" });
      expect(tiny.headers["content-encoding"]).toBeUndefined();
      expect(tiny.body.toString("utf8")).toBe(tinyPayload);

      const sse = await rawGet(`${address}events`, { "accept-encoding": "gzip, br" });
      expect(sse.headers["content-encoding"]).toBeUndefined();
    } finally {
      await server.close();
      rmSync(root, { force: true, recursive: true });
    }
  });
});
