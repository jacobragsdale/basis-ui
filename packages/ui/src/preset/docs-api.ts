/* The app's own API in `vp run docs`, read from its `openapi.json` with the walk every task shares (openapi-walk.ts), so
 * an agent reads an operation here rather than printing the document with a script of its own:
 *
 *   vp run docs api        each operation: its id, method, path and summary
 *   vp run docs api/ID     one operation: its parameters, its request body and each response, each schema resolved
 *                          one level, a `$ref` by its name (docs-schema.ts); and the generated client's names for it,
 *                          where the generated files hold them */

import { readdirSync } from "node:fs";
import path from "node:path";

import { camel, operationNamed, pascal, readApi, resolved } from "./api-operations.ts";
import type { ApiDocument, ApiOperation, ApiParameter } from "./api-operations.ts";
import { cut, width, wrap } from "./docs-entry.ts";
import { described, namedWithin, schemaLines, typeOf } from "./docs-schema.ts";
import { searchable } from "./docs-search.ts";
import type { Searchable } from "./docs-search.ts";
import { readOptional } from "./files.ts";
import { objectOf, operationEntries } from "./openapi-walk.ts";
import type { Schema } from "./openapi-walk.ts";
import { documentFile, generatedFolder } from "./orval-options.ts";

/** What the operation is: its summary and its description, on one line. */
function aboutOf(document: Schema, operation: ApiOperation): string {
  const entry = operationEntries(document).find((one) => one.id === operation.id);
  const description = entry?.operation["description"];
  return [operation.summary, typeof description === "string" ? description : undefined]
    .filter((part) => part !== undefined && part !== "")
    .join(": ");
}

/** The parameters' descriptions, which api-operations.ts leaves out, by where each is and its name. */
function parameterDescriptions(document: Schema, id: string): ReadonlyMap<string, unknown> {
  const entry = operationEntries(document).find((one) => one.id === id);
  const lists: unknown[] = [entry?.item["parameters"], entry?.operation["parameters"]];
  const declared = lists.flatMap((list): unknown[] => (Array.isArray(list) ? list : []));
  return new Map(
    declared.map((value) => {
      const held = resolved(document, value);
      return [`${String(held["in"])} ${String(held["name"])}`, held["description"]];
    }),
  );
}

function parameterLine({ name, in: place, required, schema }: ApiParameter): string {
  return `  ${name}${required ? "" : "?"}: ${typeOf(schema)}, in the ${place}`;
}

function parameterSection(document: Schema, operation: ApiOperation): string[] {
  if (operation.parameters.length === 0) {
    return ["Parameters: none."];
  }
  const about = parameterDescriptions(document, operation.id);
  return [
    "Parameters:",
    ...operation.parameters.flatMap((parameter) =>
      described(parameterLine(parameter), about.get(`${parameter.in} ${parameter.name}`)),
    ),
  ];
}

function bodySection(document: Schema, operation: ApiOperation): string[] {
  return operation.body === undefined
    ? []
    : [
        "",
        `Body, application/json: ${typeOf(operation.body)}`,
        ...schemaLines(document, operation.body, "  "),
      ];
}

/** Each response: a success with its schema's fields, an error by its schema's name and its description. */
function responseSection(document: Schema, operation: ApiOperation): string[] {
  return [
    "",
    "Responses:",
    ...operation.responses.flatMap(({ content, description, status }) => {
      const media = Object.entries(content);
      const success = /^2\d\d$/u.test(status);
      const head = media.map(([type, schema]) => `${type}: ${typeOf(schema)}`).join("; ");
      const line = `  ${status} ${head === "" ? "no body" : head}`;
      return [
        cut(success || description === "" ? line : `${line}. ${description}`, width),
        ...(success ? media.flatMap(([, schema]) => schemaLines(document, schema, "    ")) : []),
      ];
    }),
  ];
}

/** Whether a generated file's text exports `name`. */
function exportsName(text: string | undefined, name: string): boolean {
  return (
    text !== undefined &&
    new RegExp(String.raw`export (?:const|function) ${name}\b`, "u").test(text)
  );
}

/** Every generated model file's text. */
async function modelTexts(folder: string): Promise<string[]> {
  let names: string[] = [];
  try {
    names = readdirSync(folder).filter((name) => name.endsWith(".ts"));
  } catch {
    return [];
  }
  const texts = await Promise.all(names.map(async (name) => readOptional(path.join(folder, name))));
  return texts.flatMap((text) => text ?? []);
}

/** The schemas an operation's body and responses name, as `Trade` for a list of trades. */
function schemasNamed(operation: ApiOperation): string[] {
  const schemas = [
    operation.body,
    ...operation.responses.flatMap(({ content }) => Object.values(content)),
  ];
  return [...new Set(schemas.flatMap((schema) => namedWithin(schema) ?? []))];
}

/** The generated client's files: the client, its mock handlers and its models. */
interface Generated {
  readonly client: string | undefined;
  readonly mocks: string | undefined;
  readonly models: readonly string[];
}

async function generatedFiles(root: string): Promise<Generated> {
  const folder = path.join(root, generatedFolder);
  const [client, mocks, models] = await Promise.all([
    readOptional(path.join(folder, "client.ts")),
    readOptional(path.join(folder, "client.msw.ts")),
    modelTexts(path.join(folder, "model")),
  ]);
  return { client, mocks, models };
}

/** The generated client's names for the operation, as far as the generated files hold them. */
function clientSentence({ client, mocks, models }: Generated, operation: ApiOperation): string {
  const [cased, call] = [pascal(operation.id), camel(operation.id)];
  const handler = `get${cased}MockHandler`;
  const statuses = [
    ...(mocks ?? "").matchAll(new RegExp(String.raw`export const (${handler}\d{3})\b`, "gu")),
  ].map((match) => match[1] ?? "");
  const types = schemasNamed(operation)
    .map((name) => pascal(name))
    .filter((name) => models.some((text) => exportsName(text, name)));
  return [
    exportsName(client, `use${cased}`)
      ? `The client's hook is use${cased} from #api/client.ts`
      : "",
    exportsName(client, call) ? `, and ${call} sends the request outside React` : "",
    types.length === 0 ? "" : `; its types and Zod schemas: ${types.join(", ")}`,
    exportsName(mocks, handler) ? `. Tests serve it with ${handler} from #api/mocks.ts` : "",
    statuses.length === 0 ? "" : `, or one status with ${statuses.join(", ")}`,
    `. vp run fixtures new ${operation.id} writes a fixture of it.`,
  ]
    .join("")
    .replace(/^\. /u, "");
}

async function clientLines(root: string, operation: ApiOperation): Promise<string[]> {
  const files = await generatedFiles(root);
  return files.client === undefined
    ? ["", "The client is not generated: run vp run client-pull to write src/api/generated/."]
    : ["", ...wrap(clientSentence(files, operation))];
}

/** The app's API document, or `undefined` when it has none to read. */
function apiDocument(root: string): ApiDocument | undefined {
  try {
    return readApi(root);
  } catch {
    return undefined;
  }
}

/** `vp run docs api`. */
function apiListing(root: string): string {
  const api = readApi(root);
  const operations = [...api.operations.values()];
  const routes = operations.map((operation) => `${operation.method} ${operation.template}`);
  const idWidth = Math.max(0, ...operations.map((operation) => operation.id.length));
  const routeWidth = Math.max(0, ...routes.map((route) => route.length));
  const [first] = operations;
  if (first === undefined) {
    return `${documentFile} declares no operation with an operationId: copy the API's document with vp run client-pull PATH TAG.`;
  }
  return [
    `The operations in ${documentFile}:`,
    ...operations.map((operation, index) =>
      cut(
        `  ${operation.id.padEnd(idWidth)}  ${(routes[index] ?? "").padEnd(routeWidth)}  ${aboutOf(api.document, operation)}`,
        width,
      ),
    ),
    "",
    `Print one with vp run docs api/ID, such as vp run docs api/${first.id}.`,
  ].join("\n");
}

/** `vp run docs api/ID`, or an operation's id alone. */
async function operationText(root: string, id: string): Promise<string> {
  const api = readApi(root);
  const operation = operationNamed(api, id);
  return [
    `${operation.id}: ${operation.method} ${operation.template}, in ${documentFile}`,
    ...wrap(aboutOf(api.document, operation)),
    "",
    ...parameterSection(api.document, operation),
    ...bodySection(api.document, operation),
    ...responseSection(api.document, operation),
    ...(await clientLines(root, operation)),
  ].join("\n");
}

/** `vp run docs api --json`. */
function apiJson(root: string): string {
  const api = readApi(root);
  const operations = [...api.operations.values()].map((operation) => ({
    about: aboutOf(api.document, operation),
    id: operation.id,
    method: operation.method,
    path: operation.template,
  }));
  return JSON.stringify({ document: documentFile, kind: "api", operations }, undefined, 2);
}

/** `vp run docs api/ID --json`: the operation, and each schema its body and responses name, one level down. */
function operationJson(root: string, id: string): string {
  const api = readApi(root);
  const operation = operationNamed(api, id);
  const schemas = Object.fromEntries(
    schemasNamed(operation).map((name) => [
      name,
      objectOf(resolved(api.document, { $ref: `#/components/schemas/${name}` })),
    ]),
  );
  const about = aboutOf(api.document, operation);
  return JSON.stringify({ about, kind: "operation", ...operation, schemas }, undefined, 2);
}

/** The listing and each operation, as the search sees them, when the app has a document to read. */
function apiSearchables(root: string): Searchable[] {
  const api = apiDocument(root);
  if (api === undefined) {
    return [];
  }
  return [
    searchable({ kind: "page", module: "api", name: "api" }, [
      `The operations of the app's API, in ${documentFile}`,
    ]),
    ...[...api.operations.values()].map((operation) =>
      searchable({ kind: "operation", module: "api", name: operation.id }, [
        aboutOf(api.document, operation),
        `${operation.method} ${operation.template}`,
      ]),
    ),
  ];
}

export { apiDocument, apiJson, apiListing, apiSearchables, operationJson, operationText };
