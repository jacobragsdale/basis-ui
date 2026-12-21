/* The canvases' tokens: each names variables that `@basis/ui`'s theme has, and the chart colours a canvas draws without
 * a stylesheet are the theme's own. */

import { readFileSync } from "node:fs";

import { describe, expect, test } from "vite-plus/test";

import { mapChartColors, plainChartColors, tokenStyles } from "#theme/tokens.ts";

const css = readFileSync(new URL("../../../ui/src/styles/theme.css", import.meta.url), "utf8");

/** The value of `--name` in the theme's light block. */
function valueOf(name: string): string | undefined {
  const start = css.indexOf("\n:root {");
  const block = css.slice(start, css.indexOf("\n}", start));
  return new RegExp(`^ {2}--${name}: (?<value>[^;]+);`, "mu").exec(block)?.groups?.["value"];
}

/** What `pattern` finds as `name` in `text`, each once. */
function named(text: string, pattern: RegExp): string[] {
  return [...new Set([...text.matchAll(pattern)].map((match) => match.groups?.["name"] ?? ""))];
}

describe("the tokens' stylesheet", () => {
  test("names only variables the theme has", () => {
    const used = named(tokenStyles, /var\(--(?<name>[\w-]+)\)/gu);
    expect(used).toContain("card-foreground");
    expect(used.filter((name) => !new RegExp(`^ {2}--${name}: `, "mu").test(css))).toStrictEqual(
      [],
    );
  });

  test("registers each colour and length, so that a canvas reads a concrete value, and no font", () => {
    const registered = named(tokenStyles, /@property --px-(?<name>[\w-]+) /gu);
    expect(registered).toStrictEqual(expect.arrayContaining(["accent", "row-height", "chart-1"]));
    expect(registered).not.toContain("font-family");
    expect(tokenStyles).toContain(
      '@property --px-row-height { syntax: "<length>"; inherits: true; initial-value: 24px; }',
    );
  });

  test("declares the same tokens in light and in dark", () => {
    const [, light = "", dark = ""] = tokenStyles.split('[data-px-scheme="');
    const declaration = / (?<name>--px-[\w-]+): /gu;
    expect(named(light, declaration)).toContain("--px-accent");
    expect(named(dark, declaration)).toStrictEqual(named(light, declaration));
  });
});

test("the chart colours a canvas draws without a stylesheet are the theme's in light mode", () => {
  expect(plainChartColors).toStrictEqual(mapChartColors((variable) => valueOf(variable) ?? ""));
});
