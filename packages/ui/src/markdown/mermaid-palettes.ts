// Written by `vp run @basis/ui#theme`; do not edit by hand. Hex palettes for Mermaid diagrams derived from each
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
  ink: {
    dark: {
      background: "#0b121b",
      border: "#2c3b4c",
      card: "#101925",
      chart1: "#59b8eb",
      chart2: "#d54f00",
      chart3: "#2fa172",
      chart4: "#c68610",
      fontFamily: '"Inter Variable", ui-sans-serif, system-ui, sans-serif',
      foreground: "#ecf4ff",
      muted: "#1b2838",
      mutedForeground: "#acbccf",
      primary: "#79c1f0",
      primaryForeground: "#0b121b",
      primaryRule: "#179bdb",
    },
    light: {
      background: "#eff3f8",
      border: "#cbd4de",
      card: "#ffffff",
      chart1: "#007abb",
      chart2: "#ea5e4c",
      chart3: "#1c9a83",
      chart4: "#c17c00",
      fontFamily: '"Inter Variable", ui-sans-serif, system-ui, sans-serif',
      foreground: "#161e27",
      muted: "#e4eaf0",
      mutedForeground: "#4a5869",
      primary: "#005f8a",
      primaryForeground: "#ffffff",
      primaryRule: "#0086c1",
    },
  },
};

export { mermaidPalettes };
export type { MermaidPalette };
