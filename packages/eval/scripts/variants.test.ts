/* What prove makes of the check's result on a task's variant (scripts/variants.ts): a variant that passes must pass,
 * and one that fails must fail only in the tests it names, with the message it names. */

import { describe, expect, test } from "vite-plus/test";

import { variantMiss } from "./variants.ts";

const failing = { fails: [{ says: "a message says the trade changed", test: "says when" }] };

describe("a variant's verdict", () => {
  test("holds when a variant that passes passes, and misses when it fails", () => {
    const spec = { about: "own words", passes: true } as const;
    expect(variantMiss(spec, { failed: [], ok: true, passed: ["one"] })).toBeUndefined();
    expect(
      variantMiss(spec, { failed: [{ message: "x", name: "one" }], ok: false, passed: [] }),
    ).toBe("the check failed a variant it must pass");
  });

  test("holds when a variant that fails fails as it names, and misses when it passes", () => {
    const spec = { about: "not saved", ...failing };
    const named = {
      message: "AssertionError: a message says the trade changed since it was opened",
      name: "amending a trade says when the trade changed",
    };
    expect(variantMiss(spec, { failed: [named], ok: false, passed: [] })).toBeUndefined();
    expect(variantMiss(spec, { failed: [], ok: true, passed: ["all"] })).toBe(
      "the check passed a variant it must fail",
    );
  });

  test("misses when the check fails a variant elsewhere, or with another message", () => {
    const spec = { about: "not saved", ...failing };
    const elsewhere = { message: "No row shows trade 4002", name: "amending a trade opens" };
    expect(variantMiss(spec, { failed: [elsewhere], ok: false, passed: [] })).toBe(
      "the check failed it elsewhere too: amending a trade opens",
    );
    const other = { message: "timed out", name: "amending a trade says when the trade changed" };
    expect(variantMiss(spec, { failed: [other], ok: false, passed: [] })).toContain(
      "the check failed it elsewhere too",
    );
  });
});
