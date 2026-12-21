/* What the lint rule basis/no-suppressions reads in a comment (src/preset/suppressions.ts): a directive on a later line
 * of a block comment is one TypeScript honours, and one named within a sentence turns nothing off. */

import { describe, expect, test } from "vite-plus/test";

import { suppressionIn } from "#preset/suppressions.ts";

describe("suppressionIn", () => {
  test("finds a type directive on a block comment's later line, where TypeScript reads it", () => {
    expect(suppressionIn(" the API sends a string here\n * @ts-expect-error ")).toStrictEqual({
      directive: "@ts-expect-error",
      rules: [],
    });
    expect(suppressionIn("*\n * Why the value is a string.\n * @ts-ignore\n ")).toStrictEqual({
      directive: "@ts-ignore",
      rules: [],
    });
  });

  test("passes a comment that only names a directive within a sentence", () => {
    expect(suppressionIn(" this page writes no @ts-ignore, as AGENTS.md says")).toBeUndefined();
    expect(suppressionIn(" the eslint-disable comment was removed")).toBeUndefined();
  });
});
