/* Arrow stays columnar. Only columns a query touches get dense keys. A viewport reads
 * untouched columns directly from the appropriate batch, including timestamp micros. */
import { DataType, DateUnit, Precision, TimeUnit, Vector } from "apache-arrow";
import type { Field } from "apache-arrow";
import { encode } from "./dictionary.ts";
import type { Dictionary } from "./dictionary.ts";
import { reader } from "#frame/readers.ts";
import type { CellValue } from "#frame/cell.ts";

type Key = string | number | bigint | boolean | null;
type Numeric = number | bigint;
const words = 4;
const base = 4_294_967_296;
const sign = 2_147_483_648;
const extended = base - 1;
const bits = 128;
const highWord = 3;
const zero = 0n;

function wideDecimal(data: Uint32Array, offset: number): bigint {
  let result = zero;
  for (let word = words - 1; word >= 0; word -= 1) {
    result = result * BigInt(base) + BigInt(data[offset + word] ?? 0);
  }
  return BigInt.asIntN(bits, result);
}

function decimal(data: Uint32Array, offset: number): Numeric {
  const low = data[offset] ?? 0;
  const high = data[offset + 1] ?? 0;
  const extension = high >= sign ? extended : 0;
  if (data[offset + 2] === extension && data[offset + highWord] === extension) {
    const value = (high >= sign ? high - base : high) * base + low;
    if (Number.isSafeInteger(value)) {
      return value;
    }
  }
  return wideDecimal(data, offset);
}
const intBits = 32;
const longBits = 64;
function isType(value: unknown): value is DataType {
  return value instanceof DataType;
}
function typeOf(field: Field): DataType {
  const type: unknown = field.type;
  if (isType(type)) {
    return type;
  }
  throw new Error("Invalid type.");
}
function supported(field: Field): boolean {
  const type: unknown = field.type;
  if (DataType.isDecimal(type)) {
    return type.bitWidth === bits && type.scale >= 0 && type.scale <= type.precision;
  }
  return (
    DataType.isUtf8(type) ||
    DataType.isBool(type) ||
    (DataType.isInt(type) &&
      type.isSigned &&
      (type.bitWidth === intBits || type.bitWidth === longBits)) ||
    (DataType.isDate(type) && type.unit === DateUnit.DAY) ||
    (DataType.isTimestamp(type) && type.unit === TimeUnit.MICROSECOND) ||
    (DataType.isFloat(type) && type.precision === Precision.DOUBLE)
  );
}

function key(cell: CellValue): Key {
  switch (cell.kind) {
    case "null": {
      return null;
    }
    case "timestamp": {
      return cell.micros;
    }
    case "date": {
      return cell.days;
    }
    case "decimal": {
      return cell.unscaled;
    }
    case "number": {
      return Number.isNaN(cell.value) ? null : cell.value;
    }
    case "integer":
    case "text":
    case "boolean": {
      return cell.value;
    }
    default: {
      return cell satisfies never;
    }
  }
}

interface Prepared {
  readonly numbers: Float64Array;
  readonly wide: ReadonlyMap<number, bigint>;
  readonly safeSum: boolean;
}

// NaN marks a missing value or a row held exactly in wide. The absolute bound proves
// that every partial sum (including all parents and split totals) fits in 53 bits.
function numericValues(chunk: {
  readonly values: unknown;
}): Uint32Array | BigInt64Array | Int32Array | Float64Array {
  const values: unknown = chunk.values;
  if (
    values instanceof Uint32Array ||
    values instanceof BigInt64Array ||
    values instanceof Int32Array ||
    values instanceof Float64Array
  ) {
    return values;
  }
  throw new Error("Expected a numeric column.");
}
function narrow(value: Numeric, index: number, wide: Map<number, bigint>): number {
  if (typeof value === "bigint" && !Number.isSafeInteger(Number(value))) {
    wide.set(index, value);
    return Number.NaN;
  }
  return Number(value);
}
function prepare(vector: Vector): Prepared {
  const numbers = new Float64Array(vector.length);
  const wide = new Map<number, bigint>();
  let bound = 0;
  let index = 0;
  function batch(chunk: Vector["data"][number]): void {
    const values = numericValues(chunk);
    for (let row = 0; row < chunk.length; row += 1) {
      const value =
        values instanceof Uint32Array ? decimal(values, row * words) : (values[row] ?? Number.NaN);
      const amount = chunk.getValid(row) ? narrow(value, index, wide) : Number.NaN;
      numbers[index] = amount;
      if (!Number.isNaN(amount)) {
        bound += Math.abs(amount);
      }
      index += 1;
    }
  }
  for (const chunk of vector.data) {
    batch(chunk);
  }
  return { numbers, wide, safeSum: wide.size === 0 && Number.isSafeInteger(bound) };
}

class Column {
  public readonly field: Field;
  public readonly type: DataType;
  readonly #vector: Vector;
  #prepared?: Prepared;
  #encoding?: Dictionary;
  public readonly read: (row: number) => Key;

  public constructor(field: Field, vector: Vector) {
    if (!supported(field)) {
      throw new Error(`Unsupported prototype type for ${field.name}: ${String(field.type)}`);
    }
    this.field = field;
    this.type = typeOf(field);
    this.#vector = vector;
    let end = 0;
    const parts = vector.data.map((chunk) => {
      const start = end;
      end += chunk.length;
      return { start, end, cell: reader(field, new Vector([chunk])) };
    });
    let [part] = parts;
    this.read = (row: number): Key => {
      if (part === undefined || row < part.start || row >= part.end) {
        part = parts.find((batch) => row < batch.end);
      }
      if (part === undefined) {
        throw new Error("Row outside the table.");
      }
      return key(part.cell(row - part.start));
    };
  }

  public get numeric(): Prepared {
    this.#prepared ??= prepare(this.#vector);
    return this.#prepared;
  }

  public get dictionary(): Dictionary {
    if (!DataType.isUtf8(this.field.type)) {
      throw new Error(`Prototype groups and splits require text: ${this.field.name}`);
    }
    this.#encoding ??= encode(this.#vector);
    return this.#encoding;
  }

  public accessor(): (row: number) => Key {
    if (DataType.isUtf8(this.field.type)) {
      const { ids, labels } = this.dictionary;
      return function text(row: number): Key {
        return labels[ids[row] ?? 0] ?? null;
      };
    }
    if (DataType.isBool(this.field.type)) {
      return this.read;
    }
    const { numbers, wide } = this.numeric;
    return function prepared(row: number): Key {
      const value = numbers[row] ?? Number.NaN;
      return Number.isNaN(value) ? (wide.get(row) ?? null) : value;
    };
  }
}

export { Column };
export type { Source } from "./table.ts";
export type { Dictionary } from "./dictionary.ts";
export type { Key, Numeric };
