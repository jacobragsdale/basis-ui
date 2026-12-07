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
  readonly foreground: string;
  readonly muted: string;
  readonly mutedForeground: string;
  readonly primary: string;
  readonly primaryForeground: string;
}

const mermaidPalettes: Readonly<Record<string, Readonly<Record<Mode, MermaidPalette>>>> = {
  default: {
    dark: {
      background: "#0f1012",
      border: "#34373b",
      card: "#141618",
      chart1: "#3c7dde",
      chart2: "#d54f00",
      chart3: "#2fa172",
      chart4: "#c68610",
      foreground: "#edf1f5",
      muted: "#232528",
      mutedForeground: "#b6bbc1",
      primary: "#60a7ff",
      primaryForeground: "#0f1012",
    },
    light: {
      background: "#f0f3f6",
      border: "#d0d4d8",
      card: "#ffffff",
      chart1: "#2a78d6",
      chart2: "#ea5e4c",
      chart3: "#179f6d",
      chart4: "#c37d00",
      foreground: "#171a1d",
      muted: "#e8ebef",
      mutedForeground: "#55595e",
      primary: "#0058ad",
      primaryForeground: "#ffffff",
    },
  },
  desk: {
    dark: {
      background: "#080a0c",
      border: "#2b3034",
      card: "#0e1114",
      chart1: "#3c7dde",
      chart2: "#d54f00",
      chart3: "#2fa172",
      chart4: "#c68610",
      foreground: "#e4e8ed",
      muted: "#1b1e22",
      mutedForeground: "#b0b5ba",
      primary: "#00c3c3",
      primaryForeground: "#080a0c",
    },
    light: {
      background: "#e9edf2",
      border: "#c5cbd1",
      card: "#f4f7fa",
      chart1: "#2a78d6",
      chart2: "#e65b49",
      chart3: "#0b9b6a",
      chart4: "#bd7a00",
      foreground: "#141619",
      muted: "#e1e6eb",
      mutedForeground: "#4f5357",
      primary: "#005f5f",
      primaryForeground: "#ffffff",
    },
  },
  "high-contrast": {
    dark: {
      background: "#070708",
      border: "#7d8186",
      card: "#070708",
      chart1: "#3c7dde",
      chart2: "#d54f00",
      chart3: "#2fa172",
      chart4: "#c68610",
      foreground: "#f7faff",
      muted: "#181a1c",
      mutedForeground: "#d3d8de",
      primary: "#a4c5ff",
      primaryForeground: "#070708",
    },
    light: {
      background: "#ffffff",
      border: "#65696e",
      card: "#ffffff",
      chart1: "#2a78d6",
      chart2: "#ea5e4c",
      chart3: "#18a06e",
      chart4: "#c57f00",
      foreground: "#040608",
      muted: "#eaedf1",
      mutedForeground: "#2f3338",
      primary: "#003aa9",
      primaryForeground: "#ffffff",
    },
  },
};

export { mermaidPalettes };
export type { MermaidPalette };
