/* Stable byte passes preserve the primary-key order within ties. Offset before
 * extracting digits so every safe integer range works, even above 32 bits. */
const base = 256;
type Values = Float64Array | Uint32Array;
interface Range {
  min: number;
  max: number;
}

function bounds(values: Values): Range | null {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const value of values) {
    if (Number.isSafeInteger(value)) {
      min = Math.min(min, value);
      max = Math.max(max, value);
    } else if (!Number.isNaN(value)) {
      return null;
    }
  }
  return Number.isSafeInteger(max - min + 1) ? { min, max } : null;
}

function digits(values: Values, range: Range, descending: boolean): Float64Array {
  const { min, max } = range;
  const keys = new Float64Array(values.length);
  for (let index = 0; index < values.length; index += 1) {
    const value = values[index] ?? Number.NaN;
    const key = descending ? max - value : value - min;
    keys[index] = Number.isNaN(value) ? max - min + 1 : key;
  }
  return keys;
}

function positions(keys: Uint8Array): Uint32Array {
  const offsets = new Uint32Array(base);
  for (const key of keys) {
    const bucket = key;
    offsets[bucket] = (offsets[bucket] ?? 0) + 1;
  }
  let start = 0;
  for (const [bucket, size] of offsets.entries()) {
    offsets[bucket] = start;
    start += size;
  }
  return offsets;
}
function pass(rows: Uint32Array, out: Uint32Array, keys: Uint8Array): void {
  const offsets = positions(keys);
  for (const row of rows) {
    const bucket = keys[row] ?? 0;
    const slot = offsets[bucket] ?? 0;
    out[slot] = row;
    offsets[bucket] = slot + 1;
  }
}

function order(rows: Uint32Array, keys: Float64Array, span: number): void {
  const scratch = new Uint32Array(rows.length);
  let input = rows;
  for (let place = 1; place <= span; place *= base) {
    const out = input === rows ? scratch : rows;
    pass(input, out, new Uint8Array(keys));
    input = out;
    for (let index = 0; index < keys.length; index += 1) {
      keys[index] = Math.floor((keys[index] ?? 0) / base);
    }
  }
  if (input !== rows) {
    rows.set(input);
  }
}

function radix(rows: Uint32Array, values: Values, descending: boolean): boolean {
  const range = bounds(values);
  if (!range) {
    return false;
  }
  const keys = digits(values, range, descending);
  order(rows, keys, range.max - range.min + 1);
  return true;
}
export { radix };
