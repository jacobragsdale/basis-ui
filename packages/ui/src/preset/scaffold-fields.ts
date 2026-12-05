/* The fields a scaffold lays out, read from an object schema: each property's name, its label, the kind of value it
 * holds, and the display format the API declares for it, as the generated client's `displayFormats` holds it. A
 * property that holds an object, or a list of anything but an enum's values, is left out, and named in the page's
 * opening comment. Also the code a scaffold writes values in: an identifier or a property's access, and a value as a
 * TypeScript literal. */

import { componentName, resolved } from "./api-operations.ts";
import { objectOf } from "./openapi-walk.ts";
import type { Schema } from "./openapi-walk.ts";
import { readDisplayFormat } from "#format/display-format.ts";

import { displayFormatsOf } from "./display-formats.ts";
import { isRate, labelOf } from "./scaffold-labels.ts";
import { wordsOf } from "./schema-example.ts";

/** What a field holds: a flag, one of an enum's values or a list of them, a date, an instant, a time of day
 * (`format: time`), a number, or text. */
type FieldKind = "boolean" | "choice" | "choices" | "date" | "instant" | "number" | "text" | "time";

interface Field {
  readonly name: string;
  readonly label: string;
  readonly kind: FieldKind;
  readonly required: boolean;
  /** Whether the API may send `null` for it. */
  readonly nullable: boolean;
  /** A choice's values, or a list's, in the schema's order. */
  readonly options: readonly string[];
  /** The code of its display format, as `displayFormats.CouponRow.interest`, if the API declares one. */
  readonly format: string | undefined;
  /** The kind of display format its `x-basis-format` declares, as `price32` for a Treasury price in 32nds. */
  readonly formatKind: string | undefined;
  /** Whether it holds a price typed in 32nds, as `99-16+`: by its `x-basis-format`'s `price32`, its schema's `format:
   * price32`, or, with neither, a name that says 32nds, as `price_32nds`; a name `price` alone does not, since an FX
   * rate or a share's price is one too. */
  readonly price32: boolean;
  /** Whether it holds text of several lines: a `maxLength` over 200, or, with none, a name that says it holds notes
   * or a comment. */
  readonly long: boolean;
  /** Whether it holds a rate, a fraction typed in percent or basis points: its display format is `pct` or `bps`, or,
   * with none, its name is `rate`, `yield` or `coupon`. */
  readonly rate: boolean;
  readonly description: string | undefined;
}

interface Fields {
  readonly fields: readonly Field[];
  /** The properties left out, which hold an object or a list. */
  readonly skipped: readonly string[];
}

/** A property's schema and whether it allows `null`, a nullable union unwrapped to its other member. What the
 * property says beside a `$ref`, as its own description, is kept over what the reference holds, as OpenAPI 3.1 reads
 * it. */
function unwrapped(
  document: Schema,
  property: unknown,
): { readonly schema: Schema; readonly nullable: boolean } {
  const { $ref: _reference, ...beside } = objectOf(property);
  const schema = { ...resolved(document, property), ...beside };
  const members: unknown = schema["anyOf"] ?? schema["oneOf"];
  if (Array.isArray(members)) {
    const others: unknown[] = members.filter((member) => objectOf(member)["type"] !== "null");
    return others.length === 1 && others.length < members.length
      ? { nullable: true, schema: { ...schema, ...resolved(document, others[0]) } }
      : { nullable: false, schema };
  }
  const { type } = schema;
  return Array.isArray(type) && type.includes("null")
    ? { nullable: true, schema: { ...schema, type: type.find((one) => one !== "null") } }
    : { nullable: schema["nullable"] === true, schema };
}

/** The kind of a string's field: a date, an instant, a time of day, or text. */
function textKind({ format }: Schema): FieldKind {
  const kinds: Readonly<Record<string, FieldKind>> = {
    date: "date",
    "date-time": "instant",
    time: "time",
  };
  return typeof format === "string" ? (kinds[format] ?? "text") : "text";
}

/** An enum's values, when they are all strings: none for a schema with no enum, `undefined` for one of other values. */
function choicesOf(schema: Schema): readonly string[] | undefined {
  const choices: unknown = schema["enum"];
  if (!Array.isArray(choices) || choices.length === 0) {
    return [];
  }
  return choices.every((choice) => typeof choice === "string") ? choices : undefined;
}

/** A field's kind and its choices' values. */
interface KindRead {
  readonly kind: FieldKind;
  readonly options: readonly string[];
}

/** The kinds a schema's type alone gives. */
const typeKinds: Readonly<Record<string, FieldKind>> = {
  boolean: "boolean",
  integer: "number",
  number: "number",
};

/** A list's kind: a list of an enum's values, or `undefined` for a list of anything else. */
function listKind(document: Schema, schema: Schema): KindRead | undefined {
  const items = choicesOf(resolved(document, schema["items"]));
  return items === undefined || items.length === 0
    ? undefined
    : { kind: "choices", options: items };
}

/** The kind of a field, and a choice's or a list's values; `undefined` for an object, or a list of anything but an
 * enum's values. */
function kindOf(document: Schema, schema: Schema): KindRead | undefined {
  const { type } = schema;
  const typed = typeof type === "string" ? typeKinds[type] : undefined;
  if (typed !== undefined) {
    return { kind: typed, options: [] };
  }
  if (type === "array") {
    return listKind(document, schema);
  }
  const choices = choicesOf(schema);
  if (choices === undefined || choices.length > 0) {
    return choices === undefined ? undefined : { kind: "choice", options: choices };
  }
  return type === "string" ? { kind: textKind(schema), options: [] } : undefined;
}

/** The most characters a field of one line holds; a `maxLength` past it is text of several lines. */
const longestLine = 200;

/** The last word of a name that says a field holds notes or a comment, as `notes` or `trader_comment`. */
const notesName = /(?:^|_|[a-z](?=[A-Z]))(?:comments?|notes?|remarks)$/iu;

/** Whether a text field holds several lines: by its `maxLength`, or by its name where it declares none. */
function isLong(name: string, { maxLength }: Schema): boolean {
  return typeof maxLength === "number" ? maxLength > longestLine : notesName.test(name);
}

/** A name as an identifier's part, or a quoted key where it is not one. */
function access(name: string): string {
  return /^[$A-Z_a-z][\w$]*$/u.test(name) ? `.${name}` : `[${JSON.stringify(name)}]`;
}

/** A name that says a number is a price in 32nds, read as words: `price_32nds`, `priceIn32nds`, `clean_price_32`. */
const price32Name = /\b(?:price|px) ?(?:in ?)?32(?:nds)?$/u;

/** Where a scaffold reads fields: the document, and the component whose display formats they take. */
interface Source {
  readonly document: Schema;
  readonly component: string | undefined;
  readonly required: ReadonlySet<string>;
}

/** The field a property is, or `undefined` for one that holds an object or a list. */
function fieldOf(
  { document, component, required }: Source,
  name: string,
  property: unknown,
): Field | undefined {
  const { schema, nullable } = unwrapped(document, property);
  const read = kindOf(document, schema);
  if (read === undefined) {
    return undefined;
  }
  const { kind, options } = read;
  const { title, description } = schema;
  const formats = component === undefined ? {} : (displayFormatsOf(document)[component] ?? {});
  const formatKind =
    kind === "number" ? readDisplayFormat(schema["x-basis-format"])?.kind : undefined;
  return {
    price32:
      kind === "number" &&
      (formatKind === undefined
        ? schema["format"] === "price32" || price32Name.test(wordsOf(name).toLowerCase())
        : formatKind === "price32"),
    description: typeof description === "string" ? description.split("\n").join(" ") : undefined,
    format:
      component !== undefined && name in formats
        ? `displayFormats${access(component)}${access(name)}`
        : undefined,
    formatKind,
    kind,
    label: labelOf(name, title),
    long: kind === "text" && isLong(name, schema),
    name,
    nullable,
    options,
    rate: kind === "number" && isRate(name, formatKind),
    required: required.has(name),
  };
}

/** The fields of the object `given` describes, by the document's components. */
function fieldsOf(document: Schema, given: Schema): Fields {
  const schema = resolved(document, given);
  const listed: unknown = schema["required"];
  const source = {
    component: componentName(given),
    document,
    required: new Set(Array.isArray(listed) ? listed.map(String) : []),
  };
  const read = Object.entries(objectOf(schema["properties"])).map(
    ([name, property]) => [name, fieldOf(source, name, property)] as const,
  );
  return {
    fields: read.flatMap(([, field]) => field ?? []),
    skipped: read.flatMap(([name, field]) => (field === undefined ? [name] : [])),
  };
}

/** An integer's digits in groups of three, as the lint's numeric-separators-style writes them once there are five
 * or more; a fraction's digits stay as they are. */
function grouped(digits: string): string {
  const fewest = 5;
  return digits.length < fewest ? digits : digits.replaceAll(/\B(?=(?:\d{3})+$)/gu, "_");
}

/** A number as a TypeScript literal, its digits grouped. */
function numberLiteral(value: number): string {
  const text = String(value);
  const parts = /^(?<sign>-?)(?<whole>\d+)(?<fraction>\.\d+)?$/u.exec(text)?.groups;
  if (parts === undefined) {
    return text;
  }
  const { sign = "", whole = "", fraction = "" } = parts;
  return `${sign}${grouped(whole)}${fraction}`;
}

/** A JSON value as a TypeScript literal, keys unquoted where they are identifiers. */
function literalOf(value: unknown): string {
  if (typeof value === "number") {
    return numberLiteral(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => literalOf(item)).join(", ")}]`;
  }
  if (typeof value === "object" && value !== null) {
    const entries = Object.entries(value).map(
      ([key, held]) =>
        `${access(key).startsWith(".") ? key : JSON.stringify(key)}: ${literalOf(held)}`,
    );
    return `{ ${entries.join(", ")} }`;
  }
  return JSON.stringify(value) ?? "undefined";
}

export { access, fieldsOf, literalOf, unwrapped };
export type { Field, FieldKind, Fields };
