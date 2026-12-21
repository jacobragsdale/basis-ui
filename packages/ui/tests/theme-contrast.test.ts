/* The theme's values are edited by hand in src/styles/theme.css, so this holds each text colour to WCAG 2.2's 4.5:1 on
 * the surfaces it sits on, and each control's edge and focus ring to 3:1, in light and dark. */

import { readFileSync } from "node:fs";

import { describe, expect, test } from "vite-plus/test";

const css = readFileSync(new URL("../src/styles/theme.css", import.meta.url), "utf8");

test("the copy of Inter that draws digits of one width is the package's file", () => {
  const file = "inter-latin-opsz-normal.woff2";
  const bytes = (folder: string): Buffer =>
    readFileSync(new URL(`${folder}/${file}`, import.meta.url));
  expect(
    bytes("../src/styles/fonts").equals(bytes("../node_modules/@fontsource-variable/inter/files")),
  ).toBe(true);
});

/** A mode's tokens, by name; dark holds light's where it sets none. */
function tokensOf(selector: string): Map<string, string> {
  const start = css.indexOf(`\n${selector} {`);
  const block = css.slice(start, css.indexOf("\n}", start));
  return new Map(
    [...block.matchAll(/^ {2}--(?<name>[\w-]+): (?<value>[^;]+);/gmu)].map((match) => [
      match.groups?.["name"] ?? "",
      match.groups?.["value"] ?? "",
    ]),
  );
}

const light = tokensOf(":root");
const modes = { dark: new Map([...light, ...tokensOf(".dark")]), light };

function clip(value: number): number {
  return Math.min(1, Math.max(0, value));
}

/** WCAG's relative luminance of an opaque `oklch(L C H)`, by Björn Ottosson's matrices, clipped to sRGB. */
function luminance(colour: string): number {
  const parts = /^oklch\((?<l>[\d.]+) (?<c>[\d.]+) (?<h>[\d.]+)\)$/u.exec(colour)?.groups;
  if (parts === undefined) {
    throw new Error(`${colour} is no opaque oklch colour.`);
  }
  const lightness = Number(parts["l"]);
  const chroma = Number(parts["c"]);
  const hue = (Number(parts["h"]) * Math.PI) / 180;
  const a = chroma * Math.cos(hue);
  const b = chroma * Math.sin(hue);
  const long = (lightness + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const medium = (lightness - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const short = (lightness - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const red = clip(4.0767416621 * long - 3.3077115913 * medium + 0.2309699292 * short);
  const green = clip(-1.2684380046 * long + 2.6097574011 * medium - 0.3413193965 * short);
  const blue = clip(-0.0041960863 * long - 0.7034186147 * medium + 1.707614701 * short);
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(first: string, second: string): number {
  const [darker = 0, lighter = 0] = [luminance(first), luminance(second)].toSorted((x, y) => x - y);
  return (lighter + 0.05) / (darker + 0.05);
}

const surfaces = ["background", "card", "popover", "sidebar"];
const statuses = ["destructive", "success", "warning", "info"];
/** Each text token, with the surfaces it is drawn on. */
const text: readonly (readonly [string, readonly string[]])[] = [
  ["foreground", [...surfaces, "muted", "selection", "highlight"]],
  ["muted-foreground", [...surfaces, "muted"]],
  ["primary", ["background", "card"]],
  ["primary-foreground", ["primary", "primary-hover", "primary-active"]],
  ["secondary-foreground", ["secondary", "secondary-hover", "secondary-active"]],
  ["accent-foreground", ["accent"]],
  ["gain", ["background", "card"]],
  ["loss", ["background", "card"]],
  ...statuses.map((name) => [name, ["background", "card", `${name}-subtle`]] as const),
  ...statuses.map((name) => [`${name}-foreground`, [name]] as const),
  ...["dev", "qa", "prod"].map((name) => [`env-${name}-foreground`, [`env-${name}`]] as const),
];
const edges: typeof text = [
  ["input", ["background", "card"]],
  ["ring", ["background", "card"]],
];

function tooFaint(
  tokens: ReadonlyMap<string, string>,
  pairs: typeof text,
  least: number,
): string[] {
  return pairs.flatMap(([ink, papers]) =>
    papers.flatMap((paper) => {
      const ratio = contrast(tokens.get(ink) ?? "", tokens.get(paper) ?? "");
      return ratio < least ? [`${ink} on ${paper} is ${ratio.toFixed(2)}:1`] : [];
    }),
  );
}

describe.each(Object.entries(modes))("the theme in %s", (_mode, tokens) => {
  test("shows text at 4.5:1 or more", () => {
    expect(tooFaint(tokens, text, 4.5)).toStrictEqual([]);
  });

  test("shows a control's edge and focus ring at 3:1 or more", () => {
    expect(tooFaint(tokens, edges, 3)).toStrictEqual([]);
  });
});
