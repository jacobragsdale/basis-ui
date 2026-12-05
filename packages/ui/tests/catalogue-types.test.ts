/* Every type the catalogue writes is TypeScript a reader can take as written: each parses as a type, with its brackets
 * and quotes balanced, and a Base UI part's `render` names the props it is called with. A type sliced from one file
 * with another file's positions, as `ComponentRenderFn<, ButtonState>` and `ComponentRenderFn<my-px dat, ta>` were,
 * fails here. Reads the committed catalogue.json, which catalogue.test.ts holds to the source. */

import { readFileSync } from "node:fs";

import { parseSync } from "oxc-parser";
import { describe, expect, test } from "vite-plus/test";

import { catalogueSchema } from "#catalogue/format.ts";

const committed: unknown = JSON.parse(
  readFileSync(new URL("../catalogue.json", import.meta.url), "utf8"),
);
const catalogue = catalogueSchema.parse(committed);

/** Each type the catalogue writes for a component, with where it is: each prop's, and each type it extends. */
const types: readonly (readonly [string, string])[] = [
  ...catalogue.components.flatMap(({ name, props }) =>
    props.map((prop) => [`${name}.${prop.name}`, prop.type] as const),
  ),
  ...catalogue.components.flatMap(({ name, extends: extended }) =>
    extended.map((type) => [`${name} extends`, type] as const),
  ),
];

const closing: Readonly<Record<string, string>> = { "(": ")", "<": ">", "[": "]", "{": "}" };
const closers = new Set([")", ">", "]", "}"]);
const quotes = new Set(['"', "'", "`"]);

/** Whether `type`'s brackets nest and close, outside its quoted strings, and its quotes close. An arrow's `=>` is no
 * bracket. */
function balanced(type: string): boolean {
  const open: string[] = [];
  let quote: string | undefined = undefined;
  for (let index = 0; index < type.length; index += 1) {
    const char = type.charAt(index);
    if (quote !== undefined) {
      quote = char === quote ? undefined : quote;
    } else if (quotes.has(char)) {
      quote = char;
    } else if (char in closing) {
      open.push(closing[char] ?? "");
    } else if (
      closers.has(char) &&
      type.slice(index - 1, index + 1) !== "=>" &&
      open.pop() !== char
    ) {
      return false;
    }
  }
  return open.length === 0 && quote === undefined;
}

/** Why `type` is not a type TypeScript reads, or `undefined` when it is one. */
function parseError(type: string): string | undefined {
  const { errors } = parseSync("type.ts", `type Prop = ${type};`, { lang: "ts" });
  return errors[0]?.message;
}

describe("the catalogue's types", () => {
  test("there are types to read", () => {
    expect(types.length).toBeGreaterThan(1000);
  });

  test("each has its brackets and quotes balanced", () => {
    expect(types.filter(([, type]) => !balanced(type))).toStrictEqual([]);
  });

  test("each parses as a TypeScript type", () => {
    expect(
      types.flatMap(([where, type]) => {
        const error = parseError(type);
        return error === undefined ? [] : [`${where}: ${type} (${error})`];
      }),
    ).toStrictEqual([]);
  });

  // Base UI's default for a part's props, HTMLProps, is in Base UI's file; read with the positions of the file that
  // names the part, it was a slice of whatever text stood there.
  test("a Base UI part's render takes the element's props by their name", () => {
    const renders = types.filter(
      ([where, type]) => where.endsWith(".render") && type.includes("ComponentRenderFn<"),
    );
    expect(renders.length).toBeGreaterThan(50);
    expect(
      renders.filter(
        ([, type]) =>
          !/ComponentRenderFn<(?:HTMLProps|React\.ComponentPropsWithRef<'\w+'>), [A-Z{]/u.test(
            type,
          ),
      ),
    ).toStrictEqual([]);
  });
});
