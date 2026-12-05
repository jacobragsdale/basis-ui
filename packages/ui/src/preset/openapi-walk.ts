/* The one walk over an OpenAPI document's operations, for every task that reads the app's `openapi.json`: the
 * scaffolds and `vp run fixtures new` (api-operations.ts), the fixtures' check (fixture-document.ts), the client's
 * generation (orval-options.ts) and `vp run review`. Each operation is one under a method a request names, with an
 * `operationId`, as orval generates a function for it; each task reads of it what it needs. Imports nothing a Vite
 * config could not, since orval-options.ts runs in one. */

import { z } from "zod";

/** A JSON Schema, or any other object of the document, as the document holds it: an object of members. */
type Schema = Readonly<Record<string, unknown>>;

const recordSchema = z.record(z.string(), z.unknown());

/** `value` as an object of members, or `{}` when it is none. */
function objectOf(value: unknown): Schema {
  const parsed = recordSchema.safeParse(value);
  return parsed.success ? parsed.data : {};
}

/** The methods a path item holds operations under, as the document names them. */
const methods = ["get", "put", "post", "delete", "patch"] as const;

/** An operation, where the document holds it. */
interface OperationEntry {
  readonly id: string;
  /** The path's template, as `/bonds/{security}`. */
  readonly template: string;
  /** In lower case, as the path item names it. */
  readonly method: (typeof methods)[number];
  /** The path item that holds the operation, with the parameters its operations share. */
  readonly item: Schema;
  readonly operation: Schema;
}

/** Whether `document` holds its operations as an OpenAPI document does, in an object of paths. */
function hasPaths(document: unknown): boolean {
  return recordSchema.safeParse(objectOf(document)["paths"]).success;
}

/** Each operation in `document`, path by path in the document's order; none when it holds none. */
function operationEntries(document: unknown): readonly OperationEntry[] {
  return Object.entries(objectOf(objectOf(document)["paths"])).flatMap(([template, value]) => {
    const item = objectOf(value);
    return methods.flatMap((method) => {
      const operation = objectOf(item[method]);
      const id = operation["operationId"];
      return typeof id === "string" ? [{ id, item, method, operation, template }] : [];
    });
  });
}

/** Each status an operation declares, with the media types it answers it in and each one's member, `$ref`s not
 * followed. */
function responsesOf(operation: Schema): readonly (readonly [string, Schema])[] {
  return Object.entries(objectOf(operation["responses"])).map(([status, response]) => [
    status,
    objectOf(objectOf(response)["content"]),
  ]);
}

export { hasPaths, objectOf, operationEntries, responsesOf };
export type { OperationEntry, Schema };
