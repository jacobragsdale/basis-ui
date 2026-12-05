/* What names a record in a scaffold: the key a table gives `getRowId`, and the identifier a detail page's or an edit
 * form's title and breadcrumb carry. It is the resource's primary key: the property a GET of one record names in its
 * path, as `trade_id` for `GET /trades/{trade_id}`; else `id`, where the schema requires it; else the one property
 * the schema requires whose name says it is the record's id, as `trade_id` of a `Trade`; else the only identifier it
 * requires. A table whose rows have none of these is named by every identifier together, as a position's book and
 * security, or by its whole row. */

import { arrowStream } from "#api/fetch.ts";

import { camel, componentName, resolved, successOf } from "./api-operations.ts";
import type { ApiDocument, ApiOperation } from "./api-operations.ts";
import type { Schema } from "./openapi-walk.ts";
import { fieldsOf } from "./scaffold-fields.ts";
import type { Field } from "./scaffold-fields.ts";
import type { Scaffold } from "./scaffold-plan.ts";
import { wordsOf } from "./schema-example.ts";

/** The property that names a record, and why, as the comment beside the code that reads it says. */
interface RecordKey {
  readonly field: Field;
  readonly why: string;
}

/** A path parameter of a GET that reads one record, as `trade_id` of `GET /trades/{trade_id}`. */
interface NamingParameter {
  readonly name: string;
  readonly reader: string;
}

/** A field whose name says it holds an identifier: an id, as `id`, `security_id` or `tradeId`, or a security's code. */
const identifierName = /(?:^|_)(?:id|cusip|isin|sedol|figi)$/iu;
/** A camel-case name ending in an id, `tradeId`, where `paid` is no id. */
const camelIdentifierName = /[a-z]Id$/u;

/** Whether a field's name says it holds an identifier. */
function namesAnIdentifier({ name }: Field): boolean {
  return identifierName.test(name) || camelIdentifierName.test(name);
}

/** The fields a record always holds as text, a number or a choice, which alone can name it. */
function keyable(fields: readonly Field[]): readonly Field[] {
  return fields.filter(
    ({ kind, required, nullable }) =>
      required && !nullable && (kind === "text" || kind === "choice" || kind === "number"),
  );
}

/** Whether two names are one, written in snake or camel case: `trade_id` and `tradeId`. */
function sameName(one: string, other: string): boolean {
  return one === other || camel(one) === camel(other);
}

/** The field a GET's path parameter names, where one does. */
function byParameter(
  fields: readonly Field[],
  parameters: readonly NamingParameter[],
): RecordKey | undefined {
  for (const { name, reader } of parameters) {
    const field = fields.find((one) => sameName(one.name, name));
    if (field !== undefined) {
      return { field, why: `${reader} reads one by it` };
    }
  }
  return undefined;
}

/** The field the schema requires whose name says it is the model's id, as `trade_id` of a `Trade`. */
function byModel(fields: readonly Field[], model: string | undefined): RecordKey | undefined {
  if (model === undefined) {
    return undefined;
  }
  const own = `${wordsOf(model).toLowerCase().replaceAll(" ", "_")}_id`;
  const field = fields.find((one) => sameName(one.name, own));
  return field === undefined
    ? undefined
    : { field, why: `the schema requires it, and its name says it is the ${model}'s id` };
}

/** The resource's primary key among `fields`, the properties of what `model` names, and why; `undefined` where none is
 * one. `parameters` are the path parameters of the GET that reads one record. */
function primaryKey(
  fields: readonly Field[],
  {
    model,
    parameters,
  }: { readonly model: string | undefined; readonly parameters: readonly NamingParameter[] },
): RecordKey | undefined {
  const present = keyable(fields);
  const id = present.find(({ name }) => name === "id");
  const identifiers = present.filter((field) => namesAnIdentifier(field));
  const [only] = identifiers;
  return (
    byParameter(present, parameters) ??
    (id === undefined ? undefined : { field: id, why: "the schema requires it" }) ??
    byModel(present, model) ??
    (identifiers.length === 1 && only !== undefined
      ? { field: only, why: "it is the one identifier the schema requires" }
      : undefined)
  );
}

/** The path parameters `operation` takes, each with the GET that reads one record by it, for a page of one record. */
function ownParameters(operation: ApiOperation): readonly NamingParameter[] {
  return operation.parameters
    .filter((parameter) => parameter.in === "path")
    .map(({ name }) => ({ name, reader: `${operation.method} ${operation.template}` }));
}

/** Whether `template` is `list`'s path and one parameter more, as `/trades/{trade_id}` is of `/trades`. */
function isBelow(list: string, template: string): boolean {
  const rest = template.startsWith(`${list}/`) ? template.slice(list.length + 1) : "";
  return /^\{[^/{}]+\}$/u.test(rest);
}

/** The GETs that read one row of a list: at the list's path and one parameter more, as `GET /trades/{trade_id}` of
 * `GET /trades`, or answering the row's own schema, each with the parameter it adds. */
function rowReaders(
  api: ApiDocument,
  list: ApiOperation,
  row: unknown,
): readonly NamingParameter[] {
  const rowComponent = componentName(row);
  const listed = new Set(list.parameters.map(({ name }) => name));
  return [...api.operations.values()].flatMap((operation) => {
    if (operation.method !== "GET" || operation === list) {
      return [];
    }
    const answer = successOf(operation)?.content["application/json"];
    const below = isBelow(list.template, operation.template);
    const answers =
      rowComponent !== undefined &&
      answer !== undefined &&
      componentName(answer) === rowComponent &&
      resolved(api.document, answer)["type"] !== "array";
    if (!below && !answers) {
      return [];
    }
    return operation.parameters
      .filter((parameter) => parameter.in === "path" && !listed.has(parameter.name))
      .map(({ name }) => ({ name, reader: `GET ${operation.template}` }));
  });
}

/** The fields that together name a row where no one key does: every field the rows always hold whose name says it is
 * an identifier, as a position's book and security; none where no field does, since a column of values, as a side or
 * a book, repeats from row to row. */
function identifierFields(fields: readonly Field[]): readonly Field[] {
  return keyable(fields).filter((field) => namesAnIdentifier(field));
}

/** The JSON schema of an operation's success, if it answers one. */
function answerOf(operation: ApiOperation): unknown {
  const success = successOf(operation);
  return success === undefined || arrowStream in success.content
    ? undefined
    : success.content["application/json"];
}

/** What names the record a scaffold shows: a table's row key, by the GET that reads one row, or the key of the record a
 * page shows or an edit form opens on. A form of a new record names none. */
function keyOf(
  api: ApiDocument,
  { kind, operation, resource }: Pick<Scaffold, "kind" | "operation" | "resource">,
  shape: Schema,
): RecordKey | undefined {
  if (kind === "form") {
    return resource === undefined
      ? undefined
      : primaryKey(resource.fields.fields, {
          model: componentName(answerOf(resource.operation)),
          parameters: ownParameters(resource.operation),
        });
  }
  return primaryKey(fieldsOf(api.document, shape).fields, {
    model: componentName(shape),
    parameters: kind === "table" ? rowReaders(api, operation, shape) : ownParameters(operation),
  });
}

/** A field of a record as text, as `String(row.trade_id)` for a number. */
function textOf(field: Field, read: string): string {
  return field.kind === "number" ? `String(${read})` : read;
}

export {
  answerOf,
  identifierFields,
  keyOf,
  namesAnIdentifier,
  ownParameters,
  primaryKey,
  rowReaders,
  sameName,
  textOf,
};
export type { NamingParameter, RecordKey };
