/* The README's "A stale version" is the gallery's "A form that sends its version", whose tests run it: the sample's
 * code, from the amendment's schema to AmendTrade, is the gallery's, line for line, so what the README shows is what
 * was tested. */

import { readFileSync } from "node:fs";

import { expect, test } from "vite-plus/test";

const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8");
const gallery = readFileSync(
  new URL("../../gallery/src/pages/forms-and-inputs/amend-trade.tsx", import.meta.url),
  "utf8",
);

/** The code from the amendment's schema to the line before `end`. */
function code(text: string, end: string): string {
  const start = text.indexOf("// The body's schema");
  return text.slice(start, text.indexOf(end, start)).trimEnd();
}

test("the README's stale version sample is the gallery's tested code", () => {
  const tested = code(gallery, "/** The section's query client");
  const shown = code(readme.slice(readme.indexOf("### A stale version")), "```");
  expect(tested).toContain("function AmendTrade(");
  expect(shown).toBe(tested);
});
