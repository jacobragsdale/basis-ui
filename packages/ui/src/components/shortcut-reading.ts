/* A shortcut's keys as the grammar reads them, kept for each combination, and whether the page runs on a Mac, read
 * once: the key listener asks both for every shortcut at every key press. */

import { parseSequence } from "./shortcut-keys.ts";
import type { SequenceReading } from "./shortcut-keys.ts";

/** The keys read so far: every key press compares each shortcut's keys with it, and a page declares a few dozen
 * combinations at most, each read once. Bounded all the same. */
const readingCacheSize = 256;
const readings = new Map<string, SequenceReading>();
/** Whether the page runs on a Mac, read from the browser once. */
const mac: { on?: boolean } = {};

/** `keys`, a combination or a chord, read by the grammar once. */
function readKeys(keys: string): SequenceReading {
  const cached = readings.get(keys);
  if (cached !== undefined) {
    return cached;
  }
  const reading = parseSequence(keys);
  if (readings.size >= readingCacheSize) {
    readings.clear();
  }
  readings.set(keys, reading);
  return reading;
}

/** Whether the page runs on a Mac, where `mod` is Cmd rather than Ctrl. */
function onMac(): boolean {
  mac.on ??= /Mac|iPhone|iPad/u.test(navigator.userAgent);
  return mac.on;
}

export { onMac, readKeys };
