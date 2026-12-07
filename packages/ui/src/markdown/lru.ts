/* A byte-bounded least-recently-used cache for pure derivations (parsed Markdown tokens, highlighted code spans,
 * rendered diagram templates) so revisiting a tab or document skips work without unbounded memory growth. */

interface CacheEntry<TValue> {
  readonly value: TValue;
  readonly bytes: number;
}

interface ByteCache<TValue> {
  readonly get: (key: string) => TValue | undefined;
  readonly set: (key: string, value: TValue, bytes: number) => void;
  readonly clear: () => void;
}

interface ByteCacheLimits {
  readonly maxEntries: number;
  readonly maxBytes: number;
}

interface EvictRequest<TValue> {
  readonly map: Map<string, CacheEntry<TValue>>;
  readonly limits: ByteCacheLimits;
  readonly incoming: number;
  readonly currentBytes: number;
}

/** Evicts the oldest entries until `incoming` fits inside `limits`. */
function evict<TValue>({ currentBytes, incoming, limits, map }: EvictRequest<TValue>): number {
  let total = currentBytes;
  while (map.size >= limits.maxEntries || total + incoming > limits.maxBytes) {
    const oldest = map.keys().next().value;
    if (oldest === undefined) {
      break;
    }
    const removed = map.get(oldest);
    map.delete(oldest);
    total -= removed?.bytes ?? 0;
  }
  return total;
}

/** Creates an in-memory LRU cache bounded by both entry count and approximate byte weight. */
function createByteCache<TValue>(limits: ByteCacheLimits): ByteCache<TValue> {
  const entries = new Map<string, CacheEntry<TValue>>();
  let totalBytes = 0;

  const get = (key: string): TValue | undefined => {
    const found = entries.get(key);
    if (found === undefined) {
      return undefined;
    }
    entries.delete(key);
    entries.set(key, found);
    return found.value;
  };

  const set = (key: string, value: TValue, bytes: number): void => {
    if (bytes > limits.maxBytes) {
      return;
    }
    const existing = entries.get(key);
    if (existing !== undefined) {
      totalBytes -= existing.bytes;
      entries.delete(key);
    }
    totalBytes = evict({ currentBytes: totalBytes, incoming: bytes, limits, map: entries });
    entries.set(key, { bytes, value });
    totalBytes += bytes;
  };

  return {
    clear: (): void => {
      entries.clear();
      totalBytes = 0;
    },
    get,
    set,
  };
}

export { createByteCache };
export type { ByteCache, ByteCacheLimits };
