import {
  DataType,
  Field,
  RecordBatch,
  RecordBatchStreamWriter,
  Schema,
  Struct,
  Utf8,
  makeData,
  vectorFromArray,
} from "apache-arrow";
import type { Data } from "apache-arrow";
import type { Key } from "./source.ts";

const zero = 0n;
const decimalBits = 128;
const twoTo64 = 18_446_744_073_709_551_616n;
const encoder = new TextEncoder();
const byteBits = 8;
const decimalWords = 4;

const longBits = 64;
const utf8 = new Utf8();

function validity(values: Key[]): { length: number; nullBitmap: Uint8Array; nullCount: number } {
  const { length } = values;
  const nullBitmap = new Uint8Array(Math.ceil(length / byteBits));
  let nullCount = 0;
  for (const [row, value] of values.entries()) {
    const index = Math.floor(row / byteBits);
    if (value === null) {
      nullCount += 1;
    } else {
      nullBitmap[index] = (nullBitmap[index] ?? 0) + 2 ** (row % byteBits);
    }
  }
  return { length, nullBitmap, nullCount };
}
function decimal(values: Key[]): Uint32Array {
  const { length } = values;

  const data = new Uint32Array(length * decimalWords);
  const halves = new BigInt64Array(data.buffer);
  for (let row = 0; row < length; row += 1) {
    const value = BigInt(values[row] ?? zero);
    halves[row * 2] = value;
    halves[row * 2 + 1] = BigInt.asUintN(decimalBits, value) / twoTo64;
  }
  return data;
}

function vector(values: Key[], type: DataType): Data {
  const [first] = vectorFromArray(values, type).data;
  if (!first) {
    throw new Error("Missing Arrow batch.");
  }
  return first;
}

/** A single encode for ASCII windows. Other text uses Arrow's UTF-8 builder. */
function strings(values: Key[], common: ReturnType<typeof validity>): Data {
  const data = encoder.encode(values.join(""));
  const offsets = new Int32Array(values.length + 1);
  for (let row = 0; row < values.length; row += 1) {
    const value = values[row];
    offsets[row + 1] = (offsets[row] ?? 0) + (typeof value === "string" ? value.length : 0);
  }
  if (data.length !== offsets[values.length]) {
    return vector(values, utf8);
  }
  return makeData({ type: utf8, data, valueOffsets: offsets, ...common });
}

function fixed(values: Key[], type: DataType, common: ReturnType<typeof validity>): Data {
  if (DataType.isTimestamp(type) || (DataType.isInt(type) && type.bitWidth === longBits)) {
    const data = BigInt64Array.from(values, (value) => BigInt(value ?? zero));
    return DataType.isTimestamp(type)
      ? makeData({ type, data, ...common })
      : makeData({ type, data, ...common });
  }
  return vector(values, type);
}

function raw(values: Key[], type: DataType): Data {
  const common = validity(values);
  if (DataType.isUtf8(type)) {
    return strings(values, common);
  }
  if (DataType.isDecimal(type)) {
    return makeData({ type, data: decimal(values), ...common });
  }
  if (DataType.isDate(type)) {
    return makeData({ type, data: Int32Array.from(values, Number), ...common });
  }
  return fixed(values, type, common);
}
/** Preserve repeated column names and their distinct metadata by constructing the schema positionally. */
class Batch {
  readonly #fields: Field[] = [];
  readonly #data: Data[] = [];

  public add(
    name: string,
    values: Key[],
    options: { type?: DataType; role?: string; metadata?: Record<string, string> } = {},
  ): void {
    const { type = utf8, role, metadata } = options;
    const tags = new Map(Object.entries(metadata ?? {}));
    if (role !== undefined) {
      tags.set("parallax.role", role);
    }
    this.#fields.push(new Field(name, type, true, tags));
    this.#data.push(raw(values, type));
  }

  public bytes(length: number): Uint8Array {
    const schema = new Schema(this.#fields);
    const data = makeData({
      children: this.#data,
      length,
      nullCount: 0,
      type: new Struct(schema.fields),
    });
    const writer = new RecordBatchStreamWriter();
    writer.reset(undefined, schema);
    writer.write(new RecordBatch(schema, data));
    writer.finish();
    return writer.toUint8Array(true);
  }
}
export { Batch };
