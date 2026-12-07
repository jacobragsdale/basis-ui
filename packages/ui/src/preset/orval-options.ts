/* The orval configuration every basis-ui app's client is generated with, as spike 0.2 settled it
 * (docs/spikes/orval.md). `vp run client-pull` and `vp run client-check` use it; an app keeps no orval configuration of
 * its own. It generates, from the app's `openapi.json`:
 *
 * - a Zod 4 schema per model, which keeps the fields it knows and drops the rest, so an API can add a response field
 *   without breaking a deployed UI;
 * - a TanStack Query v5 hook per operation, each response parsed by its schema in `apiFetch`, the mutator;
 * - MSW handlers for every operation and status, for tests and fixture mode;
 * - each dataset route, one that answers Arrow, as a `Blob` requested with Arrow's Accept header.
 *
 * Two settings must never change. `zod.strict` stays off, since with reusable schemas it would make every response
 * schema reject fields it does not know. And `override.zod.schemaExtension` is never set: it is the one path on which
 * orval calls TypeScript's compiler API, which TypeScript 7 does not have. */

import { readFileSync } from "node:fs";
import path from "node:path";

import type { Options } from "orval";

import { formatMocks } from "./client-mocks.ts";
import { operationEntries, responsesOf } from "./openapi-walk.ts";

/** Where an app keeps its pinned copy of the API's document, and where its generated client goes, from its root. */
const documentFile = "openapi.json";
const generatedFolder = "src/api/generated";

const arrowStream = "application/vnd.apache.arrow.stream";
const problemJson = "application/problem+json";

interface DatasetOverride {
  readonly contentType: { readonly include: readonly string[] };
  readonly requestOptions: { readonly headers: Readonly<Record<string, string>> };
}

/** Whether a media type is binary (neither JSON nor text), such as Arrow, zip, PDF, image or octet-stream. */
function isBinaryMediaType(mediaType: string): boolean {
  const lower = mediaType.toLowerCase();
  return lower !== "*/*" && !lower.includes("json") && !lower.startsWith("text/");
}

/** Finds the preferred binary media type on an operation's 200 response: Arrow first, else the first binary type. */
function binaryMediaTypeOf(operation: Readonly<Record<string, unknown>>): string | undefined {
  for (const [status, content] of responsesOf(operation)) {
    if (status === "200") {
      if (arrowStream in content) {
        return arrowStream;
      }
      const binary = Object.keys(content).find((mediaType) => isBinaryMediaType(mediaType));
      if (binary !== undefined) {
        return binary;
      }
    }
  }
  return undefined;
}

/** Binary and dataset routes: any operation whose 200 lists a binary media type (Arrow, zip, octet-stream, image) is
 * generated to request that media type via `Accept` and return a `Blob`, keeping `application/problem+json` for errors. */
function binaryOperations(document: unknown): Record<string, DatasetOverride> {
  const entries = operationEntries(document).flatMap(({ id, operation }) => {
    const mediaType = binaryMediaTypeOf(operation);
    return mediaType === undefined
      ? []
      : [
          [
            id,
            {
              contentType: { include: [mediaType, problemJson] },
              requestOptions: { headers: { Accept: mediaType } },
            },
          ] as const,
        ];
  });
  return Object.fromEntries(entries);
}

/** The app's `openapi.json` as text, or a failure with the command that copies it. */
function readText(file: string): string {
  try {
    return readFileSync(file, "utf8");
  } catch {
    throw new Error(
      `ERROR ${file} is missing, and the client is generated from it: copy the API's document with vp run client-pull PATH TAG, or vp run client-pull URL.`,
    );
  }
}

/** Reads the app's `openapi.json`, or fails with the command that copies it. */
function readDocument(file: string): unknown {
  const text = readText(file);
  try {
    const document: unknown = JSON.parse(text);
    return document;
  } catch {
    throw new Error(
      `ERROR ${file} is not JSON: copy the API's document again with vp run client-pull PATH TAG, or vp run client-pull URL, rather than editing it.`,
    );
  }
}

interface BasisOrvalOptions {
  /** The app's root folder, which holds `openapi.json` and `src/api/generated`. The working directory by default. */
  readonly root?: string;
}

/** The configuration for the app at `root`, writing to `output`. `vp run client-check` writes to a temporary folder,
 * whose files are the same as the app's would be, since every import in them is relative or names a package. */
function orvalOptions(root: string, output: string): Options {
  const input = path.resolve(root, documentFile);
  return {
    input: { target: input },
    output: {
      clean: true,
      client: "react-query",
      httpClient: "fetch",
      mock: { generators: [{ delay: false, generateEachHttpStatus: true, type: "msw" }] },
      mode: "split",
      override: {
        fetch: { forceSuccessResponse: true, runtimeValidation: true },
        // Each format's mock that orval's own fails the check its Zod output makes (client-mocks.ts).
        mock: { format: formatMocks },
        includeZodSchemaInArguments: true,
        mutator: { name: "apiFetch", path: "@basis/ui/mutator" },
        operations: binaryOperations(readDocument(input)),
        query: { signal: true, version: 5 },
        zod: {
          exactOptional: true,
          generateReusableSchemas: true,
          strict: { body: false, response: false },
          version: 4,
        },
      },
      schemas: { path: path.join(output, "model"), type: "zod" },
      target: path.join(output, "client.ts"),
    },
  };
}

/** The orval configuration for the app at `root`: one project, read from `openapi.json` and written to
 * `src/api/generated`. Its mutator is `@basis/ui/mutator`, so every call goes through `apiFetch`. */
function basisOrval({ root = process.cwd() }: BasisOrvalOptions = {}): Options {
  return orvalOptions(root, path.resolve(root, generatedFolder));
}

export { basisOrval, documentFile, generatedFolder, orvalOptions };
export type { BasisOrvalOptions };
