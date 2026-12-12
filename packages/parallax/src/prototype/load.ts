import type { RecordBatch } from "apache-arrow";
import { DataType, RecordBatchReader, Table, tableToIPC } from "apache-arrow";
import { z } from "zod";
import { declaredFormats } from "#chart/axis-styles.ts";
import type { LoadRequest } from "#engine/messages.ts";
import type { LayoutFormat } from "#layout/layout.ts";
import { Query } from "./query.ts";
import { Source } from "./table.ts";

interface Dataset {
  readonly query: Query;
  readonly schema: Uint8Array;
  readonly formats: Readonly<Record<string, LayoutFormat>>;
  readonly version: bigint;
  readonly loadedAtMicros: bigint;
  readonly sourceAsOfMicros: bigint;
  readonly nansToNull: { column: string; count: bigint }[];
}

const limit = 250_000;
const counted = z.tuple([z.string(), z.int().nonnegative()]);
const metadata = z.object({
  source_as_of_micros: z.int().nullish(),
  nans_to_null: z.array(counted).default([]),
});

function validate(schema: Table["schema"]): void {
  if (!schema?.fields.length) {
    throw new Error("Missing Arrow schema.");
  }
}
function limited(schema: Table["schema"], reader: Iterable<RecordBatch>, maxRows: number): Table {
  const batches = [];
  let rows = 0;
  for (const batch of reader) {
    rows += batch.numRows;
    if (rows > Math.min(limit, maxRows)) {
      throw new Error("Too many rows for the TypeScript worker.");
    }
    batches.push(batch);
  }
  return new Table(schema, batches);
}

// Require an explicit Arrow stream terminator. Otherwise a network truncation
// exactly between batches can be mistaken for a complete replacement.
const marker = 255;
const terminator = [marker, marker, marker, marker, 0, 0, 0, 0];
function ended(pieces: Uint8Array[]): boolean {
  let index = terminator.length;
  for (let piece = pieces.length - 1; piece >= 0 && index > 0; piece -= 1) {
    const bytes = pieces[piece];
    if (bytes) {
      for (let end = bytes.length - 1; end >= 0 && index > 0; end -= 1) {
        index -= 1;
        if (bytes[end] !== terminator[index]) {
          return false;
        }
      }
    }
  }
  return index === 0;
}
function readTable(pieces: Uint8Array[], maxRows: number): Table {
  if (!ended(pieces)) {
    throw new Error("Incomplete Arrow stream. Include the IPC end marker.");
  }
  const reader = RecordBatchReader.from(pieces);
  if (!reader.isSync()) {
    throw new Error("Expected a synchronous stream.");
  }
  const { schema } = reader.open();
  validate(schema);
  return limited(schema, reader, maxRows);
}
function nanCount(table: Table, name: string): number {
  let count = 0;
  for (const chunk of table.getChild(name)?.data ?? []) {
    const values: unknown = chunk.values;
    if (values instanceof Float64Array) {
      for (let row = 0; row < chunk.length; row += 1) {
        if (Number.isNaN(values[row]) && chunk.getValid(row)) {
          count += 1;
        }
      }
    }
  }
  return count;
}
function nanCounts(table: Table, upstream: [string, number][]): Dataset["nansToNull"] {
  const counts = new Map(upstream);
  for (const field of table.schema.fields) {
    if (DataType.isFloat(field.type)) {
      let count = counts.get(field.name) ?? 0;
      count += nanCount(table, field.name);
      if (count) {
        counts.set(field.name, count);
      }
    }
  }
  return Array.from(counts, ([column, count]) => ({ column, count: BigInt(count) }));
}

function load(request: LoadRequest, pieces: Uint8Array[], version: bigint): Dataset {
  const table = readTable(pieces, request.maxRows);
  const schema = tableToIPC(new Table(table.schema));
  const details = metadata.parse(JSON.parse(table.schema.metadata.get("parallax.load") ?? "{}"));
  return {
    query: new Query(new Source(table), request.primaryKey),
    schema,
    version,
    nansToNull: nanCounts(table, details.nans_to_null),
    formats: declaredFormats(schema),
    loadedAtMicros: BigInt(request.nowMicros),
    sourceAsOfMicros: BigInt(request.sourceAsOfMicros ?? details.source_as_of_micros ?? 0),
  };
}
export { load };
export type { Dataset };
