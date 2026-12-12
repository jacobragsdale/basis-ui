// Ink pairs a navy workspace with white panels on cool grey in light mode. Both use the same type and dimensions.
// Run `vp run @basis/ui#theme` after changing these inputs.

import { defineTheme } from "#theme/inputs.ts";
import type { StepTone } from "#theme/inputs.ts";

import { theme as base } from "./default.ts";
import { theme as editorial } from "./editorial.ts";

// Steps 1–3 separate the workspace, panels and popups. The stronger tint on the rules keeps them blue in dark mode.
const neutral: readonly StepTone[] = [
  { chromaShare: 0.55, dark: 0.181, light: 1, step: 1 },
  { chromaShare: 0.7, lightChromaShare: 0.19, dark: 0.211, light: 0.963, step: 2 },
  { chromaShare: 0.8, lightChromaShare: 0.27, dark: 0.236, light: 0.934, step: 3 },
  { chromaShare: 0.9, lightChromaShare: 0.35, dark: 0.273, light: 0.92, step: 4 },
  { chromaShare: 0.95, lightChromaShare: 0.4, dark: 0.308, light: 0.892, step: 5 },
  { chromaShare: 0.95, lightChromaShare: 0.47, dark: 0.347, light: 0.865, step: 6 },
  { chromaShare: 0.95, lightChromaShare: 0.6, dark: 0.436, light: 0.795, step: 7 },
  { chromaShare: 1, dark: 0.575, light: 0.61, step: 8 },
  { chromaShare: 1, dark: 0.68, light: 0.5, step: 9 },
  { chromaShare: 1, dark: 0.74, light: 0.45, step: 10 },
  { chromaShare: 0.85, dark: 0.79, light: 0.455, step: 11 },
  { chromaShare: 0.55, dark: 0.965, light: 0.23, step: 12 },
];

const brand: readonly StepTone[] = [
  { chromaShare: 0.04, dark: 0.18, light: 0.993, step: 1 },
  { chromaShare: 0.1, dark: 0.21, light: 0.979, step: 2 },
  { chromaShare: 0.2, dark: 0.26, light: 0.957, step: 3 },
  { chromaShare: 0.42, lightChromaShare: 0.2, dark: 0.308, light: 0.94, step: 4 },
  { chromaShare: 0.48, dark: 0.35, light: 0.91, step: 5 },
  { chromaShare: 0.55, dark: 0.39, light: 0.87, step: 6 },
  { chromaShare: 0.67, dark: 0.46, light: 0.79, step: 7 },
  { chromaShare: 1, dark: 0.654, light: 0.59, step: 8 },
  { chromaShare: 0.7, lightChromaShare: 0.96, dark: 0.782, light: 0.46, step: 9 },
  { chromaShare: 0.65, lightChromaShare: 0.94, dark: 0.823, light: 0.419, step: 10 },
  { chromaShare: 0.6, dark: 0.85, light: 0.4, step: 11 },
  { chromaShare: 0.5, dark: 0.95, light: 0.24, step: 12 },
];

const theme = defineTheme({
  ...base,
  name: "ink",
  hues: {
    ...base.hues,
    brand: { chroma: 0.14, curve: brand, hue: 238 },
    neutral: { chroma: 0.038, curve: neutral, hue: 253 },
  },
  charts: {
    ...editorial.charts,
    categorical: [
      { dark: "#59b8eb", light: "#007abb" },
      { dark: "#d54f00", light: "#ea5e4c" },
      { dark: "#2fa172", light: "#1c9a83" },
      { dark: "#c68610", light: "#c17c00" },
      { dark: "#008300", light: "#017c00" },
      { dark: "#d04782", light: "#c36d9d" },
      { dark: "#7466d6", light: "#5443a1" },
      { dark: "#e96865", light: "#c31721" },
    ],
  },
  controls: {
    compact: {
      xs: { gap: 4, height: 24, icon: 12, inset: 8, insetBesideIcon: 6 },
      sm: { gap: 5, height: 28, icon: 14, inset: 10, insetBesideIcon: 8 },
      md: { gap: 7, height: 32, icon: 16, inset: 13, insetBesideIcon: 10 },
      lg: { gap: 8, height: 36, icon: 17, inset: 16, insetBesideIcon: 12 },
    },
    comfortable: {
      xs: { gap: 4, height: 26, icon: 14, inset: 9, insetBesideIcon: 6 },
      sm: { gap: 6, height: 30, icon: 14, inset: 11, insetBesideIcon: 8 },
      md: { gap: 8, height: 36, icon: 17, inset: 14, insetBesideIcon: 11 },
      lg: { gap: 8, height: 40, icon: 18, inset: 18, insetBesideIcon: 14 },
    },
  },
  fonts: {
    ...base.fonts,
    display: editorial.fonts.display,
    num: base.fonts.mono,
    capsTracking: "0.08em",
    headingTracking: "-0.018em",
  },
  type: {
    ...base.type,
    "2xl": { letterSpacing: "-0.026em", lineHeight: "2.125rem", size: "1.875rem" },
  },
  radius: { base: "0.25rem", scale: { lg: 1, md: 0.75, sm: 0.5, xl: 1.5 } },
  pressed: { dark: 0.86, hue: "brand", light: 0.38 },
  surfaces: {
    dark: base.surfaces.dark,
    light: { ...base.surfaces.light, sidebar: 1 },
  },
  tableRows: {
    compact: { condensed: 28, default: 36, relaxed: 44 },
    comfortable: { condensed: 32, default: 40, relaxed: 48 },
  },
  shadows: {
    dark: {
      ...base.shadows.dark,
      button: "inset 0 1px 0 oklch(1 0 0 / 0.13), 0 1px 2px oklch(0 0 0 / 0.35)",
      pressed: "inset 0 1px 3px oklch(0 0 0 / 0.3)",
      field: "inset 0 1px 2px oklch(0 0 0 / 0.28)",
      raised: "inset 0 1px 0 oklch(1 0 0 / 0.035), 0 2px 4px oklch(0 0 0 / 0.22)",
    },
    light: {
      ...base.shadows.light,
      button: "inset 0 1px 0 oklch(1 0 0 / 0.18), 0 1px 2px oklch(0.22 0.04 253 / 0.13)",
      pressed: "inset 0 1px 2px oklch(0.22 0.04 253 / 0.16)",
      field: "inset 0 1px 2px oklch(0.22 0.04 253 / 0.08)",
      raised: "0 1px 2px oklch(0.22 0.04 253 / 0.06), 0 2px 5px oklch(0.22 0.04 253 / 0.05)",
    },
  },
});

export { theme };
