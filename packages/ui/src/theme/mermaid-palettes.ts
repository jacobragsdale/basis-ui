/* Mermaid theme palettes, generated at build time by `vp run @basis/ui#theme` from every shipped theme's OKLCH inputs
 * into #rrggbb hex values, because Mermaid's khroma colour library cannot parse oklch(...) values from getComputedStyle. */

import { formatHex } from "culori";

import { colourOf } from "./colours.ts";
import type { Mode, ThemeInputs } from "./inputs.ts";

const paletteTokens = {
  background: "background",
  border: "border",
  card: "card",
  chart1: "chart-1",
  chart2: "chart-2",
  chart3: "chart-3",
  chart4: "chart-4",
  foreground: "foreground",
  muted: "muted",
  mutedForeground: "muted-foreground",
  primary: "primary",
  primaryForeground: "primary-foreground",
  primaryRule: "primary-rule",
} as const;

/** Resolves one token in `theme` and `mode` to an sRGB `#rrggbb` hex string. */
function hexOf(theme: ThemeInputs, token: string, inMode: Mode): string {
  return formatHex(colourOf(theme, token, inMode)) ?? "#000000";
}

/** Builds one mode's palette object lines. */
function modeEntries(theme: ThemeInputs, inMode: Mode): string {
  const entries = [
    ...Object.entries(paletteTokens).map(
      ([key, token]) => [key, hexOf(theme, token, inMode)] as const,
    ),
    ["fontFamily", theme.fonts.sans] as const,
  ].toSorted(([left], [right]) => left.localeCompare(right));
  return entries.map(([key, value]) => `      ${key}: ${JSON.stringify(value)},`).join("\n");
}

/** Formats an object property key the same way Oxfmt does. */
function propertyKey(name: string): string {
  return /^[a-zA-Z_$][a-zA-Z0-9_$]*$/u.test(name) ? name : JSON.stringify(name);
}

/** Generates `src/markdown/mermaid-palettes.ts` with hex palettes for every shipped theme in both modes. */
function mermaidPalettesModule(themes: readonly ThemeInputs[]): string {
  const body = themes
    .map(
      (theme) => `  ${propertyKey(theme.name)}: {
    dark: {
${modeEntries(theme, "dark")}
    },
    light: {
${modeEntries(theme, "light")}
    },
  },`,
    )
    .join("\n");

  return `// Written by \`vp run @basis/ui#theme\`; do not edit by hand. Hex palettes for Mermaid diagrams derived from each
// shipped theme's OKLCH tokens in both modes, because Mermaid's khroma parser accepts hex/rgb/hsl, not oklch().

import type { Mode } from "#theme/inputs.ts";

interface MermaidPalette {
  readonly background: string;
  readonly border: string;
  readonly card: string;
  readonly chart1: string;
  readonly chart2: string;
  readonly chart3: string;
  readonly chart4: string;
  readonly fontFamily: string;
  readonly foreground: string;
  readonly muted: string;
  readonly mutedForeground: string;
  readonly primary: string;
  readonly primaryForeground: string;
  readonly primaryRule: string;
}

const mermaidPalettes: Readonly<Record<string, Readonly<Record<Mode, MermaidPalette>>>> = {
${body}
};

export { mermaidPalettes };
export type { MermaidPalette };
`;
}

export { mermaidPalettesModule };
