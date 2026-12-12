import type { Vector } from "apache-arrow";

interface Dictionary {
  readonly ids: Uint32Array;
  readonly labels: readonly (string | null)[];
}

const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const multiplier = 31;
const slots = 65_537;

interface Entry {
  readonly bytes: Uint8Array;
  readonly id: number;
}
function equal(bytes: Uint8Array, start: number, known: Uint8Array): boolean {
  for (let index = 0; index < known.length; index += 1) {
    if (bytes[start + index] !== known[index]) {
      return false;
    }
  }
  return true;
}

/** Hash collisions only evict a fast lookup. Verify every byte before sharing a code,
 * and use the text map on misses so colliding labels still have a single identity. */
function hashOf(bytes: Uint8Array, start: number, end: number): number {
  let hash = end - start;
  for (let offset = start; offset < end; offset += 1) {
    hash = Math.imul(hash, multiplier) + (bytes[offset] ?? 0);
  }
  return Math.abs(hash) % slots;
}
function encoder(
  labels: (string | null)[],
): (bytes: Uint8Array, start: number, end: number) => number {
  const cache: Entry[] = Array.from<Entry>({ length: slots });
  const ids = new Map<string, number>();
  function intern(slice: Uint8Array): number {
    const label = decoder.decode(slice);
    const id = ids.get(label) ?? labels.length;
    if (id === labels.length) {
      labels.push(label);
      ids.set(label, id);
    }
    return id;
  }
  return (bytes, start, end) => {
    const slot = hashOf(bytes, start, end);
    const hit = cache[slot];
    if (hit && hit.bytes.length === end - start && equal(bytes, start, hit.bytes)) {
      return hit.id;
    }
    const slice = bytes.subarray(start, end);
    const id = intern(slice);
    cache[slot] = { bytes: slice, id };
    return id;
  };
}

function buffers(chunk: { values: unknown; valueOffsets: unknown }): {
  bytes: Uint8Array;
  offsets: Int32Array;
} {
  const bytes: unknown = chunk.values;
  const offsets: unknown = chunk.valueOffsets;
  if (!(bytes instanceof Uint8Array && offsets instanceof Int32Array)) {
    throw new TypeError("Expected UTF-8 buffers.");
  }
  return { bytes, offsets };
}

function encode(vector: Vector): Dictionary {
  const ids = new Uint32Array(vector.length);
  const labels: (string | null)[] = vector.nullCount ? [null] : [];
  const code = encoder(labels);
  let index = 0;
  for (const chunk of vector.data) {
    const { bytes, offsets } = buffers(chunk);
    for (let row = 0; row < chunk.length; row += 1) {
      ids[index] = chunk.getValid(row) ? code(bytes, offsets[row] ?? 0, offsets[row + 1] ?? 0) : 0;
      index += 1;
    }
  }
  return { ids, labels };
}
export { encode };
export type { Dictionary };
