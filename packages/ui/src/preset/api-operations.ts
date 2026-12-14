/* OpenAPI `$ref` resolution and orval-compatible camelCase naming for fixture checks. */

import { objectOf } from "./openapi-walk.ts";
import type { Schema } from "./openapi-walk.ts";

/** The schema `schema` stands for, its `$ref`s followed within the document. */
function resolved(document: Schema, schema: unknown, seen: readonly string[] = []): Schema {
  const held = objectOf(schema);
  const reference = held["$ref"];
  if (typeof reference !== "string" || !reference.startsWith("#/") || seen.includes(reference)) {
    return held;
  }
  let target: unknown = document;
  for (const part of reference.slice(2).split("/")) {
    target = objectOf(target)[part.replaceAll("~1", "/").replaceAll("~0", "~")];
  }
  return resolved(document, target, [...seen, reference]);
}

function pascal(name: string): string {
  const words = /^[^a-z]+$/u.test(name) ? name.toLowerCase() : name;
  return (words.match(/[\dA-Za-zÀ-ſ]+/gu) ?? [])
    .map((word) => `${word.charAt(0).toUpperCase()}${word.slice(1)}`)
    .join("");
}

function camel(name: string): string {
  const cased = pascal(name);
  return `${cased.charAt(0).toLowerCase()}${cased.slice(1)}`;
}

export { camel, resolved };
