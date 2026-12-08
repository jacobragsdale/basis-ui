// The editorial theme, under data-theme="editorial": an institutional, print-like look. A white page and pure greys
// with no tint, near-black ink, hairline rules instead of shadows, 2 px corners, a square-shouldered display face for
// headings, and one accent, a cerulean: deep where it is text and vivid where it is a mark. Change a value here and run
// `vp run @basis/ui#theme`; `vp check` reports at this file whatever fails `checkTheme`.

import { defineTheme } from "#theme/inputs.ts";
import type { Step, StepTone } from "#theme/inputs.ts";

/** The status hues' twelve steps. Dark mode's backgrounds sit on a near-black page. */
const curve: readonly StepTone[] = [
  { chromaShare: 0.04, dark: 0.165, light: 0.993, step: 1 },
  { chromaShare: 0.1, dark: 0.2, light: 0.978, step: 2 },
  { chromaShare: 0.2, dark: 0.25, light: 0.955, step: 3 },
  { chromaShare: 0.28, dark: 0.28, light: 0.932, step: 4 },
  { chromaShare: 0.36, dark: 0.31, light: 0.907, step: 5 },
  { chromaShare: 0.44, dark: 0.35, light: 0.868, step: 6 },
  { chromaShare: 0.56, dark: 0.42, light: 0.79, step: 7 },
  { chromaShare: 0.76, dark: 0.57, light: 0.62, step: 8 },
  { chromaShare: 1, dark: 0.7, light: 0.5, step: 9 },
  { chromaShare: 1, dark: 0.75, light: 0.45, step: 10 },
  { chromaShare: 0.9, dark: 0.8, light: 0.46, step: 11 },
  { chromaShare: 0.5, dark: 0.95, light: 0.24, step: 12 },
];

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

/** Pure greys. Light: white page and cards (#fff), a #f7f7f7 sidebar band, #f0f0f0 fills, #d1d1d1 hairlines and
 * #121212 ink. Dark: a #0b0b0b canvas, #131313 cards and #353535 rules. Chroma is zero, so chromaShare is moot. */
const neutral: readonly StepTone[] = [
  { chromaShare: 1, dark: 0.15, light: 1, step: 1 },
  { chromaShare: 1, dark: 0.185, light: 0.976, step: 2 },
  { chromaShare: 1, dark: 0.22, light: 0.955, step: 3 },
  { chromaShare: 1, dark: 0.252, light: 0.934, step: 4 },
  { chromaShare: 1, dark: 0.284, light: 0.912, step: 5 },
  { chromaShare: 1, dark: 0.33, light: 0.861, step: 6 },
  { chromaShare: 1, dark: 0.41, light: 0.79, step: 7 },
  { chromaShare: 1, dark: 0.565, light: 0.62, step: 8 },
  { chromaShare: 1, dark: 0.68, light: 0.5, step: 9 },
  { chromaShare: 1, dark: 0.74, light: 0.44, step: 10 },
  { chromaShare: 1, dark: 0.79, light: 0.46, step: 11 },
  { chromaShare: 1, dark: 0.965, light: 0.18, step: 12 },
];

const theme = defineTheme({
  /** Series in order: cerulean, coral, teal, gold, green, magenta, violet, crimson. Every pair stays apart under
   * protanopia, deuteranopia and tritanopia, and clears 3:1 on every chart surface. */
  charts: {
    categorical: [
      { dark: "#2aa7e6", light: "#1e9bd7" },
      { dark: "#d54f00", light: "#ea5e4c" },
      { dark: "#2fa172", light: "#12957f" },
      { dark: "#c68610", light: "#c37d00" },
      { dark: "#008300", light: "#017c00" },
      { dark: "#d04782", light: "#c66f9f" },
      { dark: "#7466d6", light: "#5949a7" },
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
  /** The default's heights, with a little more horizontal inset for tracked labels. */
  controls: {
    comfortable: {
      xs: { gap: 4, height: 24, icon: 12, inset: 8, insetBesideIcon: 6 },
      sm: { gap: 4, height: 28, icon: 14, inset: 10, insetBesideIcon: 6 },
      md: { gap: 6, height: 32, icon: 16, inset: 12, insetBesideIcon: 8 },
      lg: { gap: 6, height: 36, icon: 16, inset: 14, insetBesideIcon: 10 },
    },
    compact: {
      xs: { gap: 4, height: 24, icon: 12, inset: 8, insetBesideIcon: 6 },
      sm: { gap: 4, height: 26, icon: 12, inset: 10, insetBesideIcon: 6 },
      md: { gap: 6, height: 28, icon: 14, inset: 10, insetBesideIcon: 8 },
      lg: { gap: 6, height: 32, icon: 16, inset: 12, insetBesideIcon: 8 },
    },
  },
  disabled: "50%",
  /** A 2 px ring 2 px off the control: a crisp editorial outline. */
  focus: { offset: "2px", width: "2px" },
  /** Barlow for headings and titles (a square-shouldered grotesque); Inter for text; JetBrains Mono for code. Barlow
   * is already tight, so headings take only a hair of negative tracking; capitals open wide. */
  fonts: {
    capsTracking: "0.12em",
    display: '"Barlow", "Inter Variable", ui-sans-serif, system-ui, sans-serif',
    headingTracking: "-0.01em",
    headingWeight: "600",
    mono: '"JetBrains Mono Variable", ui-monospace, monospace',
    num: '"Inter Tabular", "Inter Variable", ui-sans-serif, system-ui, sans-serif',
    sans: '"Inter Variable", ui-sans-serif, system-ui, sans-serif',
  },
  hues: {
    /** A gold amber: a solid fill under dark ink, with brown-gold text. */
    amber: {
      chroma: 0.165,
      curve: curveWith({
        9: { dark: 0.82, light: 0.83 },
        10: { dark: 0.86, light: 0.79 },
        11: { dark: 0.82, light: 0.47 },
      }),
      hue: 80,
      ink: { light: "dark" },
    },
    /** Info shares the brand's cerulean. */
    blue: { chroma: 0.135, curve: curveWith({ 11: { light: 0.465 } }), hue: 238 },
    /** Cerulean. Step 8, the ring and the rule, is as vivid as 3:1 on every ground allows. Step 9, primary text and
     * fills, is the deep cerulean that holds 5.5:1 on selection and highlight. */
    brand: {
      chroma: 0.14,
      curve: curveWith({
        4: { chromaShare: 0.3 },
        8: { chromaShare: 1, dark: 0.62, light: 0.61 },
        9: { dark: 0.72, light: 0.465 },
        10: { dark: 0.77, light: 0.42 },
        11: { dark: 0.78, light: 0.47 },
      }),
      hue: 239,
    },
    /** A deep teal-green: deep teal in light mode, mint in dark mode. */
    green: { chroma: 0.12, curve: curveWith({ 11: { light: 0.46 } }), hue: 172 },
    neutral: { chroma: 0, curve: neutral, hue: 0 },
    /** Crimson. */
    red: { chroma: 0.2, curve: curveWith({ 11: { light: 0.47 } }), hue: 26 },
  },
  motion: { control: "120ms", panel: "150ms", popup: "100ms" },
  name: "editorial",
  overlay: 0.72,
  pressed: { dark: 0.82, hue: "brand", light: 0.38 },
  /** 2 px everywhere a surface or control has a corner; badges keep the library's pill. Whole pixels at every step. */
  radius: { base: "0.125rem", scale: { lg: 1, md: 1, sm: 0.5, xl: 1 } },
  /** Flat: hairlines carry elevation. A raised shadow is a transparent zero shadow, never `none`, which would void
   * the ring hairline drawn in the same box-shadow list. Popups float on a soft shadow; in dark mode, on a faint light
   * edge. */
  shadows: {
    dark: {
      floating: "0 0 0 1px oklch(1 0 0 / 0.08), 0 16px 32px -8px oklch(0 0 0 / 0.7)",
      raised: "0 0 #0000",
    },
    light: {
      floating: "0 1px 2px 0 oklch(0 0 0 / 0.06), 0 12px 28px -6px oklch(0 0 0 / 0.16)",
      raised: "0 0 #0000",
    },
  },
  signed: {
    gain: { dark: 0.84, hue: "green", light: 0.46 },
    loss: { dark: 0.73, hue: "red", light: 0.34 },
  },
  spacing: { comfortable: "0.25rem", compact: "0.1875rem" },
  /** Light: one white plane (page, cards, popups) with grey bands for the sidebar and fills. Dark: each surface a
   * small step above the near-black page. */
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
      accent: 3,
      background: 1,
      card: 1,
      muted: 3,
      popover: 1,
      secondary: 4,
      secondaryActive: 6,
      secondaryHover: 5,
      sidebar: 2,
      sidebarAccent: 4,
    },
  },
  tableRows: {
    comfortable: { condensed: 28, default: 36, relaxed: 44 },
    compact: { condensed: 24, default: 32, relaxed: 40 },
  },
  type: {
    "2xs": { letterSpacing: "0.01em", lineHeight: "0.875rem", size: "0.625rem" },
    xs: { letterSpacing: "0em", lineHeight: "calc(1 / 0.75)", size: "0.75rem" },
    sm: { letterSpacing: "-0.006em", lineHeight: "calc(1.25 / 0.875)", size: "0.875rem" },
    base: { letterSpacing: "-0.011em", lineHeight: "calc(1.5 / 1)", size: "1rem" },
    lg: { letterSpacing: "-0.014em", lineHeight: "1.625rem", size: "1.125rem" },
    xl: { letterSpacing: "-0.017em", lineHeight: "calc(1.75 / 1.25)", size: "1.25rem" },
    "2xl": { letterSpacing: "-0.02em", lineHeight: "2rem", size: "1.5rem" },
  },
});

export { theme };
