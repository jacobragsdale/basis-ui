/* Layouts in links. A layout is compressed with deflate and written as base64url, so a shared view fits in a URL
 * parameter, and it is checked against the schema when it is read back: a link someone edited by hand fails loudly
 * instead of opening a different view. */

import { parseLayout } from "./layout.ts";
import type { Layout, LayoutInput } from "./layout.ts";

const prefix = "1.";
/** The most bytes a link's layout inflates to: far more than any layout takes, and far less than a link crafted to
 * inflate without end would fill memory with. */
const maxLayoutBytes = 262_144;

/** The bytes after passing through a compression or decompression stream. */
async function piped(
  bytes: Uint8Array<ArrayBuffer>,
  stream: CompressionStream | DecompressionStream,
): Promise<Uint8Array> {
  const output = new Blob([bytes]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(output).arrayBuffer());
}

/** Encodes a layout for a URL parameter. Deflate shrinks the many default fields to a few bytes each. */
async function encodeLayout(layout: LayoutInput): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(parseLayout(layout)));
  const compressed = await piped(json, new CompressionStream("deflate-raw"));
  return prefix + compressed.toBase64({ alphabet: "base64url", omitPadding: true });
}

/** The chunks of an inflating stream, refused once they pass `maxLayoutBytes`, when the rest is not read. */
async function chunksOf(
  reader: ReadableStreamDefaultReader<Uint8Array<ArrayBuffer>>,
): Promise<Blob> {
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let total = 0;
  // oxlint-disable-next-line eslint/no-await-in-loop -- an inflating stream is read a chunk at a time, to stop early.
  for (let read = await reader.read(); !read.done; read = await reader.read()) {
    total += read.value.byteLength;
    if (total > maxLayoutBytes) {
      reader.cancel().catch(() => null);
      throw new Error(
        `This layout link holds more than ${String(maxLayoutBytes)} bytes of layout, more than any layout takes.`,
      );
    }
    chunks.push(read.value);
  }
  return new Blob(chunks);
}

/** A link's bytes inflated, refused once they pass `maxLayoutBytes`. */
async function inflated(bytes: Uint8Array<ArrayBuffer>): Promise<Uint8Array> {
  const output = new Blob([bytes]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  const blob = await chunksOf(output.getReader());
  return new Uint8Array(await blob.arrayBuffer());
}

/** Decodes and checks a layout from a URL parameter. */
async function decodeLayout(text: string): Promise<Layout> {
  if (!text.startsWith(prefix)) {
    throw new Error("This is not a parallax layout link: it should start with 1.");
  }
  const compressed = Uint8Array.fromBase64(text.slice(prefix.length), { alphabet: "base64url" });
  const json = await inflated(compressed);
  const value: unknown = JSON.parse(new TextDecoder().decode(json));
  return parseLayout(value);
}

export { decodeLayout, encodeLayout };
