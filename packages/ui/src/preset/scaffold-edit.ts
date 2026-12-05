/* The record an edit form opens on. `vp run new form` for a PATCH or a PUT at a path with a parameter, as
 * `PATCH /trades/{trade_id}`, writes a form that reads the record with the GET that answers it, fills each field the
 * record holds from it, holds the version the body names out of sight and sends it back as it read it. The GET is the
 * one at the same path, else one that answers what the change answers, taking the same path parameters; with neither,
 * the form cannot open on the record, and that fails with the fix. */

import { camel, componentName, pascal, resolved } from "./api-operations.ts";
import type { ApiDocument, ApiOperation } from "./api-operations.ts";
import type { Schema } from "./openapi-walk.ts";
import { fixtureFor } from "./fixture-new.ts";
import type { NewFixture } from "./fixture-new.ts";
import { documentFile } from "./orval-options.ts";
import { pathParameters } from "./scaffold-code.ts";
import { fieldsOf } from "./scaffold-fields.ts";
import type { Field } from "./scaffold-fields.ts";
import { ownFixtures, refusalOf, succeeds, successOf } from "./scaffold-fixtures.ts";
import { answerOf, sameName } from "./scaffold-keys.ts";
import { filesOf } from "./scaffold-plan.ts";
import type { PathParameter, Resource, Scaffold } from "./scaffold-plan.ts";
import { modelOf, shapeOf } from "./scaffold-shape.ts";
import { wordsOf } from "./schema-example.ts";
import { TaskError } from "./task-error.ts";

/** The methods that change a record the path names. */
const changes: ReadonlySet<string> = new Set(["PATCH", "PUT"]);

/** Whether an operation changes one record: a PATCH or a PUT at a path with a parameter. */
function isEdit(operation: ApiOperation): boolean {
  return (
    changes.has(operation.method) && operation.parameters.some(({ in: place }) => place === "path")
  );
}

/** What orval generates for an operation: its request function, hook and MSW handler. */
function clientOf(operation: ApiOperation): Scaffold["client"] {
  const cased = pascal(operation.id);
  return { call: camel(operation.id), handler: `get${cased}MockHandler`, hook: `use${cased}` };
}

/** An operation's path parameters' names, in order, as one text. */
function pathNames(operation: ApiOperation): string {
  return operation.parameters
    .filter(({ in: place }) => place === "path")
    .map(({ name }) => name)
    .toSorted()
    .join(" ");
}

/** Whether a GET answers one object, which a form can open on. */
function readsOne(api: ApiDocument, operation: ApiOperation): boolean {
  const answer = answerOf(operation);
  const held = resolved(api.document, answer);
  return (
    answer !== undefined &&
    held["type"] !== "array" &&
    (held["type"] === "object" || "properties" in held)
  );
}

/** The GET that reads the record `operation` changes: the one at its path, else one that answers the component it
 * answers; each takes the same path parameters. A failure, with the fix, where there is none. */
function readerOf(api: ApiDocument, operation: ApiOperation): ApiOperation {
  const names = pathNames(operation);
  const answer = componentName(answerOf(operation));
  const readers = [...api.operations.values()].filter(
    (candidate) =>
      candidate.method === "GET" && pathNames(candidate) === names && readsOne(api, candidate),
  );
  const found =
    readers.find(({ template }) => template === operation.template) ??
    readers.find(
      (candidate) => answer !== undefined && componentName(answerOf(candidate)) === answer,
    );
  if (found === undefined) {
    const answering = answer === undefined ? "" : `, or one that answers a ${answer},`;
    throw new TaskError(
      `ERROR operation ${operation.id} (${operation.method} ${operation.template}) changes one record, and ${documentFile} has no GET at ${operation.template}${answering} that reads it, so its form cannot open on the record: add that GET to the API, or write the form by hand.`,
    );
  }
  return found;
}

/** The path a request of `operation` asks at, each path parameter its value. */
function filledPath(operation: ApiOperation, values: Readonly<Record<string, string>>): string {
  let filled = operation.template;
  for (const [name, value] of Object.entries(values)) {
    filled = filled.replaceAll(`{${name}}`, encodeURIComponent(value));
  }
  return filled;
}

/** The values the first fixture in `fixtures/` of the record's GET answered with success gives the path parameters,
 * which an edit form opens at where no fixture of the change gives them: `{}` where there is none. */
function openedValues(
  root: string,
  api: ApiDocument,
  { reader, file }: { readonly reader: ApiOperation; readonly file: string },
): Readonly<Record<string, string>> {
  return (
    ownFixtures(root, api, { file, operation: reader }).find(({ fixture }) => succeeds(fixture))
      ?.values ?? {}
  );
}

/** The fixture the page opens on: the GET's in `fixtures/` at the form's path, else one made from its schema there. */
function recordFixture(
  root: string,
  api: ApiDocument,
  {
    reader,
    file,
    values,
  }: {
    readonly reader: ApiOperation;
    readonly file: string;
    readonly values: Readonly<Record<string, string>>;
  },
): NewFixture {
  const asked = filledPath(reader, values);
  const own = ownFixtures(root, api, { file, operation: reader }).find(
    ({ fixture }) => succeeds(fixture) && fixture.request.path === asked,
  );
  const made = own?.fixture ?? fixtureFor(api, reader);
  return { ...made, request: { ...made.request, path: asked } };
}

/** The last word of a name that says a field holds a record's version: `version`, `row_version`, `etag`, `revision`. */
const versionName = /\b(?:version|e ?tag|revision)$/u;

/** The body's field that names the version of the record it changes, which the record holds by the same name, always
 * and never as null: the form sends it back as it read it, so a version the record may leave out or hold as null
 * would be sent where the body requires one, which the compiler refuses. Such a field is a field like any other. */
function versionOf(body: readonly Field[], record: readonly Field[]): Field | undefined {
  return body.find(
    (field) =>
      field.required &&
      versionName.test(wordsOf(field.name).toLowerCase()) &&
      record.some(
        (held) =>
          held.name === field.name && held.kind === field.kind && held.required && !held.nullable,
      ),
  );
}

/** The record's field a body's field is filled from: one of the same name and kind, and the same choices. */
function heldFor(field: Field, record: readonly Field[]): Field | undefined {
  return record.find(
    (held) =>
      sameName(held.name, field.name) &&
      held.kind === field.kind &&
      held.options.toSorted().join("\n") === field.options.toSorted().join("\n"),
  );
}

/** The fixture an edit form's page opens on, written beside the page unless one in `fixtures/` answers its GET. */
function recordFile(name: string): string {
  return `fixtures/${name}-current.json`;
}

/** The record an edit form of `operation` opens on, at the path `parameters` give: the GET that reads it, what it
 * answers, the fixture that answers it, and the version the body names. */
function resourceOf(
  root: string,
  api: ApiDocument,
  {
    name,
    body,
    parameters,
    reader,
  }: {
    readonly name: string;
    readonly body: Schema;
    readonly parameters: readonly PathParameter[];
    readonly reader: ApiOperation;
  },
): Resource {
  const reading = { api, kind: "page", operation: reader } as const;
  const shape = shapeOf(reading);
  const fields = fieldsOf(api.document, shape);
  const file = recordFile(name);
  const values = Object.fromEntries(
    parameters.map((parameter) => [parameter.name, parameter.value]),
  );
  return {
    client: clientOf(reader),
    fields,
    file,
    fixture: recordFixture(root, api, { file, reader, values }),
    model: modelOf(reading, shape),
    operation: reader,
    parameters: parameters.filter(({ name: parameter }) =>
      reader.parameters.some((one) => one.in === "path" && one.name === parameter),
    ),
    version: versionOf(fieldsOf(api.document, body).fields, fields.fields),
  };
}

/** The fixtures a scaffold reads: its fixture of success, the values that gives the path parameters, and a form's
 * refusal. An edit form whose change has no fixture of success opens at the record a fixture of its GET holds. */
function scaffoldFixtures(
  root: string,
  api: ApiDocument,
  {
    kind,
    name,
    operation,
    reader,
  }: Pick<Scaffold, "kind" | "name" | "operation"> & { readonly reader: ApiOperation | undefined },
): Pick<Scaffold, "fixture" | "parameters" | "refusal"> {
  const own = ownFixtures(root, api, { file: filesOf({ name }).fixture, operation });
  const success = successOf(api, operation, own);
  const opened =
    reader === undefined || own.some(({ fixture }) => succeeds(fixture))
      ? success.values
      : openedValues(root, api, { file: recordFile(name), reader });
  const parameters = pathParameters(api, operation, opened);
  const values = Object.fromEntries(
    parameters.map((parameter) => [parameter.name, parameter.value]),
  );
  const { fixture } = success;
  return {
    fixture:
      reader === undefined
        ? fixture
        : { ...fixture, request: { ...fixture.request, path: filledPath(operation, values) } },
    parameters,
    refusal: kind === "form" ? refusalOf(api, operation, own) : undefined,
  };
}

export { clientOf, heldFor, isEdit, readerOf, resourceOf, scaffoldFixtures, versionOf };
