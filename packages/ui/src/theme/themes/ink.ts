// Ink, the one theme `@basis/ui` ships, which sits at `:root`: a navy workspace with sky-blue actions in dark mode,
// white panels on cool grey with deeper blue actions in light mode, and the same type and dimensions in both. Change a
// value here, run `vp run @basis/ui#theme` to regenerate `src/styles/theme.css`; `vp check` reports at this file
// whatever fails `checkTheme`, each with the nearest value that passes.

import { defineTheme } from "#theme/inputs.ts";
import type { Step, StepTone } from "#theme/inputs.ts";

/** The twelve steps the status hues share here, so a step means the same thing on every ramp. Step 9, the solid, is a
 * banner's fill; step 11, the text, is also a status's fill under white text in light mode, so it is dark enough for
 * both. Chroma is quiet on backgrounds, full on solids and slightly calmer on text. */
const curve: readonly StepTone[] = [
  // Steps 1 and 2: page backgrounds.
  { chromaShare: 0.04, dark: 0.178, light: 0.993, step: 1 },
  { chromaShare: 0.1, dark: 0.213, light: 0.979, step: 2 },
  // Steps 3 to 5: control fills at rest, hovered and pressed; a status's tint.
  { chromaShare: 0.2, dark: 0.26, light: 0.957, step: 3 },
  { chromaShare: 0.28, dark: 0.29, light: 0.934, step: 4 },
  { chromaShare: 0.36, dark: 0.32, light: 0.909, step: 5 },
  // Steps 6 to 8: borders. Step 8 is the darkest and clears 3:1 against the page, for control outlines and rings.
  { chromaShare: 0.44, dark: 0.36, light: 0.87, step: 6 },
  { chromaShare: 0.56, dark: 0.43, light: 0.79, step: 7 },
  { chromaShare: 0.76, dark: 0.57, light: 0.62, step: 8 },
  // Steps 9 and 10: solid fills.
  { chromaShare: 1, dark: 0.7, light: 0.5, step: 9 },
  { chromaShare: 1, dark: 0.75, light: 0.45, step: 10 },
  // Steps 11 and 12: text.
  { chromaShare: 0.9, dark: 0.8, light: 0.47, step: 11 },
  { chromaShare: 0.5, dark: 0.95, light: 0.24, step: 12 },
];

/** `curve` with some steps at other lightnesses, for a hue that WCAG's contrast weighs otherwise than OKLCH's
 * lightness, or whose solid is meant to be light. */
function curveWith(
  changes: Readonly<
    Partial<Record<Step, Partial<Pick<StepTone, "chromaShare" | "dark" | "light">>>>
  >,
): readonly StepTone[] {
  return curve.map(({ chromaShare, dark, light, step }) => {
    const change = changes[step];
    return {
      chromaShare: change?.chromaShare ?? chromaShare,
      dark: change?.dark ?? dark,
      light: change?.light ?? light,
      step,
    };
  });
}

/** The neutral's own steps: surfaces, borders and text. Steps 1 to 3 separate the workspace, panels and popups. Dark
 * mode keeps the navy's full tint, and the stronger tint on the rules keeps them blue there; `lightChromaShare` calms
 * the light mode's surfaces to a cool grey. */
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

/** The brand's steps: a sky blue in dark mode, vivid with dark text on it, and a deeper blue in light mode. */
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
  /** Chart series in their fixed order: blue, orange, aqua, yellow, green, magenta, violet, red. They start from a
   * validated reference palette with its fifth and sixth slots swapped, the order closest to it in which every adjacent
   * pair stays apart under protanopia, deuteranopia and tritanopia alike, in both modes, each moved by the least that
   * passes `checkTheme`: 3:1 on every surface a chart sits on, which takes light yellow to a dark gold, and any two
   * series apart under each simulation, not only neighbours. The sequential and diverging scales run on the brand. */
  charts: {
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
    diverging: {
      high: "red",
      lightness: { "div-1": 0.42, "div-2": 0.52, "div-3": 0.62, "div-4": 0.72, "div-5": 0.82 },
      low: "brand",
      midpoint: { dark: 6, light: 4 },
      mirror: 1.24,
    },
    sequential: {
      hue: "brand",
      lightness: {
        "seq-1": 0.93,
        "seq-2": 0.86,
        "seq-3": 0.79,
        "seq-4": 0.72,
        "seq-5": 0.65,
        "seq-6": 0.58,
        "seq-7": 0.51,
        "seq-8": 0.44,
        "seq-9": 0.37,
      },
      mirror: 1.2,
    },
  },
  /** Each density's control sizes, in whole pixels: compact buttons measure 24, 28, 32 and 36 pixels from smallest to
   * largest. Each size is taller than the one before it. An icon is at least 0.873 em, the font size at which lucide's
   * glyph, drawn in 20 of its 24 units, reaches Inter's capitals, 0.727 em tall: 12 pixels beside `text-xs`, 14 beside
   * `text-sm`. */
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
  disabled: "50%",
  /** An outline's gap is transparent, so it shows the surface under it on any surface, and Windows' forced colours
   * keep it. */
  focus: { offset: "1px", width: "2px" },
  /** Every face is bundled with `@basis/ui`, so text renders alike on every desktop. Barlow, a square-shouldered
   * grotesque, for headings and titles; Inter for text; JetBrains Mono for code and for `num`, the face a canvas draws
   * numbers in, such as parallax's grids and axes, since a canvas's font cannot ask for `tabular-nums`. The DOM's numbers
   * keep the sans stack and ask with `tabular-nums`. Barlow is already tight, so headings take a little negative
   * tracking; small capitals open wide. */
  fonts: {
    mono: '"JetBrains Mono Variable", ui-monospace, monospace',
    num: '"JetBrains Mono Variable", ui-monospace, monospace',
    sans: '"Inter Variable", ui-sans-serif, system-ui, sans-serif',
    display: '"Barlow", "Inter Variable", ui-sans-serif, system-ui, sans-serif',
    headingWeight: "600",
    headingTracking: "-0.018em",
    capsTracking: "0.08em",
  },
  hues: {
    /** Amber's solid is the colour of amber, in both modes, with dark text on it: the QA banner is amber, not brown.
     * Its text step leans toward orange, which stays a colour at the darkness text needs. */
    amber: {
      chroma: 0.17,
      curve: curveWith({
        9: { dark: 0.8, light: 0.81 },
        10: { dark: 0.84, light: 0.77 },
        11: { dark: 0.81, light: 0.469 },
      }),
      hue: 68,
      ink: { light: "dark" },
    },
    blue: { chroma: 0.16, curve: curveWith({ 11: { light: 0.46 } }), hue: 245 },
    /** The firm's brand, until the firm's own replaces it: the main action, focus rings and selections. */
    brand: { chroma: 0.14, curve: brand, hue: 238 },
    green: { chroma: 0.16, curve: curveWith({ 11: { light: 0.45 } }), hue: 152 },
    /** Surfaces, borders and text: navy in dark mode, a cool grey in light mode. */
    neutral: { chroma: 0.038, curve: neutral, hue: 253 },
    red: { chroma: 0.21, curve, hue: 25 },
  },
  motion: { control: "120ms", panel: "150ms", popup: "100ms" },
  name: "ink",
  overlay: 0.7,
  /** Past step 10 in light mode and dark, where the ramp has no step left for a fill. */
  pressed: { dark: 0.86, hue: "brand", light: 0.38 },
  /** Whole pixels at every step, 2, 3, 4 and 6. */
  radius: { base: "0.25rem", scale: { lg: 1, md: 0.75, sm: 0.5, xl: 1.5 } },
  /** Shadows in layers, tinted with the neutral's hue in light mode and black in dark mode, where a shadow must be
   * deep to show at all. The light falls from straight above, so cards tiled in a grid stay square. A popup takes
   * three layers, from tight to wide. A highlight marks the top edge of a raised button, a pressed control's shadow
   * moves inside its edge, and a field sits in a faint inset. */
  shadows: {
    dark: {
      floating:
        "inset 0 1px 0 0 oklch(1 0 0 / 0.06), 0 4px 8px -2px oklch(0 0 0 / 0.4), 0 16px 32px -8px oklch(0 0 0 / 0.55)",
      raised: "inset 0 1px 0 oklch(1 0 0 / 0.035), 0 2px 4px oklch(0 0 0 / 0.22)",
      button: "inset 0 1px 0 oklch(1 0 0 / 0.13), 0 1px 2px oklch(0 0 0 / 0.35)",
      pressed: "inset 0 1px 3px oklch(0 0 0 / 0.3)",
      field: "inset 0 1px 2px oklch(0 0 0 / 0.28)",
    },
    light: {
      floating:
        "0 1px 2px 0 oklch(0.3 0.02 255 / 0.06), 0 4px 8px -2px oklch(0.3 0.02 255 / 0.08), 0 12px 24px -6px oklch(0.3 0.02 255 / 0.14)",
      raised: "0 1px 2px oklch(0.22 0.04 253 / 0.06), 0 2px 5px oklch(0.22 0.04 253 / 0.05)",
      button: "inset 0 1px 0 oklch(1 0 0 / 0.18), 0 1px 2px oklch(0.22 0.04 253 / 0.13)",
      pressed: "inset 0 1px 2px oklch(0.22 0.04 253 / 0.16)",
      field: "inset 0 1px 2px oklch(0.22 0.04 253 / 0.08)",
    },
  },
  signed: {
    gain: { dark: 0.86, hue: "green", light: 0.45 },
    loss: { dark: 0.75, hue: "red", light: 0.345 },
  },
  /** The compact density shrinks the layout's gaps and paddings by a quarter; a control's own lengths are `controls`. */
  spacing: { comfortable: "0.25rem", compact: "0.1875rem" },
  /** Light mode sets white panels and a white sidebar on a cool grey page; dark mode lifts the panels by lightness,
   * since shadows barely show on dark surfaces, and keeps the sidebar on the page's navy. Dark mode's popover is step 3,
   * so its muted fill is step 4 and its secondary and accent fills 5. */
  surfaces: {
    dark: {
      accent: 5,
      background: 1,
      card: 2,
      muted: 4,
      popover: 3,
      secondary: 5,
      secondaryActive: 7,
      secondaryHover: 6,
      sidebar: 1,
      sidebarAccent: 4,
    },
    light: {
      accent: 4,
      background: 2,
      card: 1,
      muted: 3,
      popover: 1,
      secondary: 4,
      secondaryActive: 6,
      secondaryHover: 5,
      sidebar: 1,
      sidebarAccent: 4,
    },
  },
  /** Each density's table row heights: a table's `density` picks one. Each is a multiple of 4 pixels. */
  tableRows: {
    compact: { condensed: 28, default: 36, relaxed: 44 },
    comfortable: { condensed: 32, default: 40, relaxed: 48 },
  },
  /** Tailwind's own steps, and `2xs` below them for axes and dense labels. Each step's tracking is Inter's own, from
   * its dynamic metrics, a + b·e^(c·size) em with a = -0.0223, b = 0.185 and c = -0.1745: open at the smallest sizes,
   * tighter as the size grows. `2xl` is a little larger and tighter, for Barlow's headings. */
  type: {
    "2xs": { letterSpacing: "0.01em", lineHeight: "0.875rem", size: "0.625rem" },
    xs: { letterSpacing: "0em", lineHeight: "calc(1 / 0.75)", size: "0.75rem" },
    sm: { letterSpacing: "-0.006em", lineHeight: "calc(1.25 / 0.875)", size: "0.875rem" },
    base: { letterSpacing: "-0.011em", lineHeight: "calc(1.5 / 1)", size: "1rem" },
    lg: { letterSpacing: "-0.014em", lineHeight: "1.625rem", size: "1.125rem" },
    xl: { letterSpacing: "-0.017em", lineHeight: "calc(1.75 / 1.25)", size: "1.25rem" },
    "2xl": { letterSpacing: "-0.026em", lineHeight: "2.125rem", size: "1.875rem" },
  },
});

export { theme };
