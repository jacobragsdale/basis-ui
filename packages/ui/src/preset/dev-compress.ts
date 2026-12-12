/* On-the-fly response compression for `vp dev`: compresses JavaScript, CSS, JSON, SVG, HTML, Arrow and WebAssembly
 * responses over 1 KB with brotli or gzip when the browser accepts it. */

import type { OutgoingHttpHeaders, ServerResponse } from "node:http";
import { constants, createBrotliCompress, createGzip } from "node:zlib";
import type { BrotliCompress, Gzip } from "node:zlib";

import type { Plugin } from "vite-plus";

import { acceptedEncoding } from "./dev-encoding.ts";
import type { Encoding } from "./dev-encoding.ts";

type Compressor = BrotliCompress | Gzip;
type HeadHeaders = OutgoingHttpHeaders | readonly string[];

const minimumBytes = 1024;
const largeStreamBytes = 10_485_760;
const brotliQuality = 4;
const brotliFastQuality = 1;
const gzipLevel = 4;
const gzipFastLevel = 1;
const okStatus = 200;
const noContentStatus = 204;
const partialContentStatus = 206;
const notModifiedStatus = 304;

const compressibleTypes: ReadonlySet<string> = new Set([
  "application/javascript",
  "application/json",
  "application/vnd.apache.arrow.stream",
  "application/wasm",
  "application/xml",
  "text/javascript",
]);

/** Whether `contentType` names a compressible payload, skipping event streams and already-compressed binaries. */
function isCompressibleType(contentType: number | string | readonly string[] | undefined): boolean {
  const value: unknown = Array.isArray(contentType) ? contentType[0] : contentType;
  if (typeof value !== "string") {
    return false;
  }
  const mime = (value.split(";")[0] ?? "").trim().toLowerCase();
  if (mime === "text/event-stream") {
    return false;
  }
  return (
    mime.startsWith("text/") ||
    compressibleTypes.has(mime) ||
    mime.endsWith("+json") ||
    mime.endsWith("+xml")
  );
}

function compressibleStatus(statusCode: number): boolean {
  return (
    statusCode >= okStatus &&
    statusCode !== noContentStatus &&
    statusCode !== partialContentStatus &&
    statusCode !== notModifiedStatus
  );
}

function shouldCompress(response: ServerResponse, knownLength?: number): boolean {
  if (response.headersSent || !compressibleStatus(response.statusCode)) {
    return false;
  }
  if (
    response.getHeader("content-encoding") !== undefined ||
    !isCompressibleType(response.getHeader("content-type"))
  ) {
    return false;
  }
  const headerLength = Number(response.getHeader("content-length"));
  const size = Number.isFinite(headerLength) && headerLength > 0 ? headerLength : knownLength;
  return size === undefined || size >= minimumBytes;
}

function appendVary(response: ServerResponse): void {
  const existing = response.getHeader("vary");
  const current = Array.isArray(existing) ? existing.join(", ") : String(existing ?? "");
  if (!/\baccept-encoding\b/iu.test(current)) {
    response.setHeader("vary", current === "" ? "Accept-Encoding" : `${current}, Accept-Encoding`);
  }
}

function createCompressor(encoding: Encoding, fast: boolean): Compressor {
  const quality = fast ? brotliFastQuality : brotliQuality;
  return encoding === "br"
    ? createBrotliCompress({ params: { [constants.BROTLI_PARAM_QUALITY]: quality } })
    : createGzip({ level: fast ? gzipFastLevel : gzipLevel });
}

function applyArrayHeaders(response: ServerResponse, headers: readonly string[]): void {
  const step = 2;
  for (let index = 0; index + 1 < headers.length; index += step) {
    const name = headers[index];
    const value = headers[index + 1];
    if (name !== undefined && value !== undefined) {
      response.setHeader(name, value);
    }
  }
}

function applyHeadHeaders(response: ServerResponse, headers?: HeadHeaders): void {
  if (headers === undefined) {
    return;
  }
  if (Array.isArray(headers)) {
    applyArrayHeaders(response, headers);
    return;
  }
  for (const [name, value] of Object.entries(headers)) {
    if (value !== undefined) {
      response.setHeader(name, value);
    }
  }
}

function chunkLength(chunk: unknown, encoding?: BufferEncoding): number | undefined {
  if (typeof chunk === "string") {
    return Buffer.byteLength(chunk, encoding);
  }
  return chunk instanceof Uint8Array ? chunk.byteLength : undefined;
}

function textEncodingOf(value: unknown): BufferEncoding | undefined {
  return typeof value === "string" && Buffer.isEncoding(value) ? value : undefined;
}

interface CompressionState {
  compressor: Compressor | undefined;
  decided: boolean;
  headMessage: string | undefined;
  readonly encoding: Encoding;
  readonly rawEnd: ServerResponse["end"];
  readonly rawWrite: ServerResponse["write"];
  readonly rawWriteHead: ServerResponse["writeHead"];
  readonly response: ServerResponse;
}

function pipeCompressor(state: CompressionState, compressor: Compressor): void {
  compressor.on("error", (error) => {
    state.response.destroy(error);
  });
  let socketPaused = false;
  compressor.on("data", (chunk: Buffer) => {
    if (!state.rawWrite(chunk)) {
      socketPaused = true;
      compressor.pause();
      state.response.once("drain", () => {
        socketPaused = false;
        compressor.resume();
      });
    }
  });
  compressor.on("drain", () => {
    if (!socketPaused) {
      state.response.emit("drain");
    }
  });
  compressor.on("end", () => {
    state.rawEnd();
  });
  state.response.on("close", () => {
    compressor.destroy();
  });
}

function enableCompressor(state: CompressionState): void {
  const headerLength = Number(state.response.getHeader("content-length"));
  const fast = Number.isFinite(headerLength) && headerLength >= largeStreamBytes;
  state.response.removeHeader("content-length");
  state.response.setHeader("content-encoding", state.encoding);
  appendVary(state.response);
  state.compressor = createCompressor(state.encoding, fast);
  pipeCompressor(state, state.compressor);
}

function flushHead(state: CompressionState): void {
  if (state.response.headersSent) {
    return;
  }
  if (state.headMessage === undefined) {
    state.rawWriteHead(state.response.statusCode);
  } else {
    state.rawWriteHead(state.response.statusCode, state.headMessage);
  }
}

function commitCompression(state: CompressionState, knownLength?: number): Compressor | undefined {
  if (state.decided) {
    return state.compressor;
  }
  state.decided = true;
  if (shouldCompress(state.response, knownLength)) {
    enableCompressor(state);
  }
  flushHead(state);
  return state.compressor;
}

function writeCompressed(
  compressor: Compressor,
  chunk: unknown,
  encoding?: BufferEncoding,
): boolean {
  return encoding !== undefined && typeof chunk === "string"
    ? compressor.write(chunk, encoding)
    : compressor.write(chunk);
}

function endCompressed(compressor: Compressor, chunk: unknown, encoding?: BufferEncoding): void {
  if (chunk === undefined || typeof chunk === "function") {
    compressor.end();
  } else if (encoding !== undefined && typeof chunk === "string") {
    compressor.end(chunk, encoding);
  } else {
    compressor.end(chunk);
  }
}

function attachCompression(response: ServerResponse, encoding: Encoding): void {
  const state: CompressionState = {
    compressor: undefined,
    decided: false,
    encoding,
    headMessage: undefined,
    rawEnd: response.end.bind(response),
    rawWrite: response.write.bind(response),
    rawWriteHead: response.writeHead.bind(response),
    response,
  };
  Object.assign(response, {
    end(chunk?: unknown, ...rest: readonly unknown[]): ServerResponse {
      const hasChunk = chunk !== undefined && typeof chunk !== "function";
      const textEncoding = textEncodingOf(rest[0]);
      const stream = commitCompression(state, hasChunk ? chunkLength(chunk, textEncoding) : 0);
      if (stream === undefined) {
        Reflect.apply(state.rawEnd, response, chunk === undefined ? [] : [chunk, ...rest]);
      } else {
        endCompressed(stream, chunk, textEncoding);
      }
      return response;
    },
    write(chunk: unknown, ...rest: readonly unknown[]): boolean {
      const stream = commitCompression(state);
      return stream === undefined
        ? Boolean(Reflect.apply(state.rawWrite, response, [chunk, ...rest]))
        : writeCompressed(stream, chunk, textEncodingOf(rest[0]));
    },
    writeHead(
      statusCode: number,
      statusOrHeaders?: HeadHeaders | string,
      maybeHeaders?: HeadHeaders,
    ): ServerResponse {
      response.statusCode = statusCode;
      if (typeof statusOrHeaders === "string") {
        state.headMessage = statusOrHeaders;
        applyHeadHeaders(response, maybeHeaders);
      } else {
        applyHeadHeaders(response, statusOrHeaders);
      }
      return response;
    },
  });
}

/** Compresses compressible responses over 1 KB in `vp dev` alone (`vp build` uses precompressPlugin; `vp test` stays raw). */
function devCompressPlugin(): Plugin {
  return {
    apply: (_config, { command, mode }) => command === "serve" && mode !== "test",
    configureServer: (server) => {
      server.middlewares.use((request, response, next) => {
        const encoding = acceptedEncoding(request);
        if (encoding !== undefined) {
          attachCompression(response, encoding);
        }
        next();
      });
    },
    name: "basis:dev-compress",
  };
}

export { devCompressPlugin, isCompressibleType };
