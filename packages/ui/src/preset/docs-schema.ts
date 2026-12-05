/* How `vp run docs api/ID` prints a schema of the app's API: its type on one line, as TypeScript would write it, a
 * `$ref` by its name; and an object's fields one level down, each with its description and display format, then the
 * values of each enum they name. */

import { componentName, resolved } from "./api-operations.ts";
import { wrap } from "./docs-entry.ts";
import { objectOf } from "./openapi-walk.ts";
import type { Schema } from "./openapi-walk.ts";

/** How many of an enum's values a type shows before it stops. */
const maxValues = 8;
/** How much further than its field a field's description is indented. */
const continued = "    ";

/** An enum's values, as a union of their JSON. */
function valuesOf(values: readonly unknown[]): string {
  const shown = values.slice(0, maxValues).map((value) => JSON.stringify(value));
  return values.length > maxValues ? `${shown.join(" | ")} | …` : shown.join(" | ");
}

/** The members of a union, as `anyOf`, `oneOf` or a list of types holds them. */
function choicesOf(held: Schema): readonly unknown[] | undefined {
  const choices: unknown = held["anyOf"] ?? held["oneOf"];
  if (Array.isArray(choices)) {
    return choices.map((choice: unknown) => choice);
  }
  const { format, items, type }: { format?: unknown; items?: unknown; type?: unknown } = held;
  return Array.isArray(type)
    ? type.map((one: unknown) => ({ format, items, type: one }))
    : undefined;
}

/** A type that is no union, `$ref`, enum or list: a type with its format, as `string (date)`. */
function plainType(held: Schema): string {
  const { format, type } = held;
  if (typeof type !== "string") {
    return "unknown";
  }
  return typeof format === "string" ? `${type} (${format})` : type;
}

/** A schema's type, on one line, as TypeScript would write it: a `$ref` by its name, `string (date)` with its format. */
function typeOf(schema: unknown): string {
  const held = objectOf(schema);
  const named = componentName(held);
  const choices = choicesOf(held);
  if (named !== undefined || choices !== undefined) {
    return named ?? [...new Set(choices?.map((choice) => typeOf(choice)))].join(" | ");
  }
  if (held["type"] === "array") {
    const items = typeOf(held["items"]);
    return items.includes(" | ") ? `(${items})[]` : `${items}[]`;
  }
  return Array.isArray(held["enum"]) ? valuesOf(held["enum"]) : plainType(held);
}

/** A line, and the description after it, wrapped under it. */
function described(line: string, description: unknown, indent = ""): string[] {
  const text = typeof description === "string" ? description.trim() : "";
  return text === "" ? [line] : [line, ...wrap(text, `${indent}${continued}`)];
}

/** Each field of an object schema, `?` after one it may leave out, with its display format and its description. */
function fieldLines(document: Schema, schema: unknown, indent: string): string[] {
  const object = resolved(document, schema);
  const required = new Set(Array.isArray(object["required"]) ? object["required"] : []);
  return Object.entries(objectOf(object["properties"])).flatMap(([name, value]) => {
    const held = objectOf(value);
    const format = held["x-basis-format"];
    const shown = format === undefined ? "" : `, displayed as ${JSON.stringify(format)}`;
    const mark = required.has(name) ? "" : "?";
    return described(
      `${indent}${name}${mark}: ${typeOf(held)}${shown}`,
      held["description"],
      indent,
    );
  });
}

/** The component a schema is, or holds a list of, as `Trade` for `Trade[]`. */
function namedWithin(schema: unknown): string | undefined {
  const held = objectOf(schema);
  return componentName(held) ?? componentName(held["items"]);
}

/** The values of each enum the fields of an object schema name, as `Desk = "Rates" | "Credit"`, since a field's type
 * alone does not say which values it takes. */
function enumLines(document: Schema, schema: unknown, indent: string): string[] {
  const fields = Object.values(objectOf(resolved(document, schema)["properties"]));
  const named = [...new Set(fields.flatMap((field) => namedWithin(field) ?? []))];
  return named.flatMap((name) => {
    const target = resolved(document, { $ref: `#/components/schemas/${name}` });
    return Array.isArray(target["enum"]) ? [`${indent}${name} = ${valuesOf(target["enum"])}`] : [];
  });
}

/** A schema, named, with what it is for and its fields one level down when it is an object. */
function schemaLines(document: Schema, schema: unknown, indent: string): string[] {
  const held = objectOf(schema);
  const target = held["type"] === "array" ? held["items"] : held;
  const name = namedWithin(held);
  const { description } = name === undefined ? {} : resolved(document, target);
  return [
    ...(typeof description === "string" ? wrap(`${name ?? ""}: ${description}`, indent) : []),
    ...fieldLines(document, target, indent),
    ...enumLines(document, target, indent),
  ];
}

export { described, namedWithin, schemaLines, typeOf };
