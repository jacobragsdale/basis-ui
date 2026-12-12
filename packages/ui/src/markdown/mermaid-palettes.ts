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
  default: {
    dark: {
      background: "#0f1012",
      border: "#34373b",
      card: "#141618",
      chart1: "#3c7dde",
      chart2: "#d54f00",
      chart3: "#2fa172",
      chart4: "#c68610",
      fontFamily: '"Inter Variable", ui-sans-serif, system-ui, sans-serif',
      foreground: "#edf1f5",
      muted: "#232528",
      mutedForeground: "#b6bbc1",
      primary: "#60a7ff",
      primaryForeground: "#0f1012",
      primaryRule: "#4b82c7",
    },
    light: {
      background: "#f0f3f6",
      border: "#d0d4d8",
      card: "#ffffff",
      chart1: "#2a78d6",
      chart2: "#ea5e4c",
      chart3: "#179f6d",
      chart4: "#c37d00",
      fontFamily: '"Inter Variable", ui-sans-serif, system-ui, sans-serif',
      foreground: "#171a1d",
      muted: "#e8ebef",
      mutedForeground: "#55595e",
      primary: "#0058ad",
      primaryForeground: "#ffffff",
      primaryRule: "#4c83c9",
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
      fontFamily: '"Inter Variable", ui-sans-serif, system-ui, sans-serif',
      foreground: "#e4e8ed",
      muted: "#1b1e22",
      mutedForeground: "#b0b5ba",
      primary: "#00c3c3",
      primaryForeground: "#080a0c",
      primaryRule: "#149292",
    },
    light: {
      background: "#e9edf2",
      border: "#c5cbd1",
      card: "#f4f7fa",
      chart1: "#2a78d6",
      chart2: "#e65b49",
      chart3: "#0b9b6a",
      chart4: "#bd7a00",
      fontFamily: '"Inter Variable", ui-sans-serif, system-ui, sans-serif',
      foreground: "#141619",
      muted: "#e1e6eb",
      mutedForeground: "#4f5357",
      primary: "#005f5f",
      primaryForeground: "#ffffff",
      primaryRule: "#008989",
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
      fontFamily: '"Inter Variable", ui-sans-serif, system-ui, sans-serif',
      foreground: "#f7faff",
      muted: "#181a1c",
      mutedForeground: "#d3d8de",
      primary: "#a4c5ff",
      primaryForeground: "#070708",
      primaryRule: "#71a3ff",
    },
    light: {
      background: "#ffffff",
      border: "#65696e",
      card: "#ffffff",
      chart1: "#2a78d6",
      chart2: "#ea5e4c",
      chart3: "#18a06e",
      chart4: "#c57f00",
      fontFamily: '"Inter Variable", ui-sans-serif, system-ui, sans-serif',
      foreground: "#040608",
      muted: "#eaedf1",
      mutedForeground: "#2f3338",
      primary: "#003aa9",
      primaryForeground: "#ffffff",
      primaryRule: "#1545a2",
    },
  },
  editorial: {
    dark: {
      background: "#0b0b0b",
      border: "#353535",
      card: "#131313",
      chart1: "#2aa7e6",
      chart2: "#d54f00",
      chart3: "#2fa172",
      chart4: "#c68610",
      fontFamily: '"Inter Variable", ui-sans-serif, system-ui, sans-serif',
      foreground: "#f3f3f3",
      muted: "#222222",
      mutedForeground: "#bababa",
      primary: "#3caff2",
      primaryForeground: "#0b0b0b",
      primaryRule: "#008fd0",
    },
    light: {
      background: "#ffffff",
      border: "#d1d1d1",
      card: "#ffffff",
      chart1: "#1e9bd7",
      chart2: "#ea5e4c",
      chart3: "#12957f",
      chart4: "#c37d00",
      fontFamily: '"Inter Variable", ui-sans-serif, system-ui, sans-serif',
      foreground: "#121212",
      muted: "#f0f0f0",
      mutedForeground: "#585858",
      primary: "#00608d",
      primaryForeground: "#ffffff",
      primaryRule: "#008ccc",
    },
  },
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
