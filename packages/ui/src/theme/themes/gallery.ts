// The gallery theme, under data-theme="gallery": for apps whose content is pictures, such as a collection, a catalogue
// of products or a set of photographs. It is dark-first, on a near-black with the faintest warm bias, which tints
// nothing that sits on it, the way a gallery's dark wall frames a painting; its light mode is a calm warm paper white.
// The chrome is low in chroma, a warm grey brand and quiet status hues, so no accent competes with the pictures. Its
// type is a step roomier than the default's, 16-pixel body text, and its headings are set in Source Serif 4, with the
// interface's text kept in Inter.
//
// Why Source Serif 4: of the open-licence variable serifs weighed (Newsreader, Fraunces, Source Serif 4 and EB
// Garamond), it alone is both refined at 48 to 60 pixels and sturdy at 20. Its optical size axis gives large titles a
// high-contrast display cut and small headings an open text cut, which browsers choose by size on their own; it has
// true italics, and Latin Extended covers names such as Brâncuși and Čiurlionis. Newsreader came close but is heavier
// at display sizes, Fraunces' soft, wonky forms draw attention to themselves, and EB Garamond has no optical sizes and
// turns spindly at 20 pixels on screen. Change a value here and run `vp run @basis/ui#theme`; `vp check` reports at
// this file whatever fails `checkTheme`.

import { defineTheme } from "#theme/inputs.ts";
import type { Step, StepTone } from "#theme/inputs.ts";

/** The twelve steps the status hues share, as the default's: step 9 a banner's fill, step 11 the text, which is also a
 * status's fill under white text in light mode. Dark mode's backgrounds sit lower, on the near-black page. */
const curve: readonly StepTone[] = [
  // Steps 1 and 2: page backgrounds.
  { chromaShare: 0.04, dark: 0.16, light: 0.985, step: 1 },
  { chromaShare: 0.1, dark: 0.19, light: 0.97, step: 2 },
  // Steps 3 to 5: control fills at rest, hovered and pressed; a status's tint.
  { chromaShare: 0.2, dark: 0.24, light: 0.945, step: 3 },
  { chromaShare: 0.28, dark: 0.275, light: 0.922, step: 4 },
  { chromaShare: 0.36, dark: 0.305, light: 0.898, step: 5 },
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

/** The neutral's own steps: a near-black page in dark mode, each surface a small step lighter, so a picture's own
 * darks stay the darkest thing on the page beside it; a warm paper white in light mode, its cards a step above the
 * page. The tint is a trace, so a grey in a picture still reads grey beside it. */
const neutral: readonly StepTone[] = [
  { chromaShare: 0.3, dark: 0.15, light: 0.982, step: 1 },
  { chromaShare: 0.4, dark: 0.178, light: 0.962, step: 2 },
  { chromaShare: 0.45, dark: 0.212, light: 0.94, step: 3 },
  { chromaShare: 0.5, dark: 0.245, light: 0.916, step: 4 },
  { chromaShare: 0.55, dark: 0.275, light: 0.892, step: 5 },
  { chromaShare: 0.6, dark: 0.318, light: 0.856, step: 6 },
  { chromaShare: 0.6, dark: 0.395, light: 0.784, step: 7 },
  { chromaShare: 0.6, dark: 0.56, light: 0.61, step: 8 },
  { chromaShare: 0.6, dark: 0.68, light: 0.5, step: 9 },
  { chromaShare: 0.6, dark: 0.74, light: 0.45, step: 10 },
  { chromaShare: 0.5, dark: 0.78, light: 0.46, step: 11 },
  { chromaShare: 0.35, dark: 0.94, light: 0.2, step: 12 },
];

const theme = defineTheme({
  /** Chart series in their fixed order: the default's in dark mode, and the desk theme's in light mode, which keep 3:1
   * on a page a step below white, as the paper is. A picture-led app draws few charts. */
  charts: {
    categorical: [
      { dark: "#3c7dde", light: "#2a78d6" },
      { dark: "#d54f00", light: "#e65b49" },
      { dark: "#2fa172", light: "#0b9b6a" },
      { dark: "#c68610", light: "#bd7a00" },
      { dark: "#008300", light: "#017500" },
      { dark: "#d04782", light: "#bd6797" },
      { dark: "#9188eb", light: "#5d44d4" },
      { dark: "#e96865", light: "#d13f41" },
    ],
    diverging: {
      high: "red",
      lightness: { "div-1": 0.42, "div-2": 0.52, "div-3": 0.62, "div-4": 0.72, "div-5": 0.82 },
      low: "blue",
      midpoint: { dark: 6, light: 4 },
      mirror: 1.24,
    },
    sequential: {
      hue: "blue",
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
  /** Each density's control sizes, a step taller than the default's for 16-pixel text, in whole pixels. An icon is at
   * least 0.873 em, the size at which lucide's glyph reaches Inter's capitals: 14 pixels beside `text-xs`, here 14
   * pixels, and 14 or 16 beside `text-sm`, here 16. */
  controls: {
    comfortable: {
      xs: { gap: 4, height: 26, icon: 14, inset: 8, insetBesideIcon: 6 },
      sm: { gap: 6, height: 32, icon: 14, inset: 12, insetBesideIcon: 8 },
      md: { gap: 8, height: 38, icon: 16, inset: 14, insetBesideIcon: 10 },
      lg: { gap: 8, height: 44, icon: 16, inset: 18, insetBesideIcon: 14 },
    },
    compact: {
      xs: { gap: 4, height: 24, icon: 14, inset: 6, insetBesideIcon: 4 },
      sm: { gap: 4, height: 28, icon: 14, inset: 10, insetBesideIcon: 6 },
      md: { gap: 6, height: 32, icon: 14, inset: 10, insetBesideIcon: 8 },
      lg: { gap: 6, height: 36, icon: 16, inset: 12, insetBesideIcon: 10 },
    },
  },
  disabled: "45%",
  /** An outline's gap is transparent, so it shows the surface under it on any surface, a picture's included. */
  focus: { offset: "2px", width: "2px" },
  /** Inter for the interface's text, and Source Serif 4 for headings and display titles, at a weight between regular
   * and medium, where its display cut is most handsome. Both are bundled with `@basis/ui`. */
  fonts: {
    mono: '"JetBrains Mono Variable", ui-monospace, monospace',
    num: '"Inter Tabular", "Inter Variable", ui-sans-serif, system-ui, sans-serif',
    sans: '"Inter Variable", ui-sans-serif, system-ui, sans-serif',
    display: '"Source Serif 4 Variable", Georgia, "Times New Roman", serif',
    headingWeight: "460",
  },
  hues: {
    /** Amber's solid is amber, with dark text on it, in both modes, as the default's. */
    amber: {
      chroma: 0.14,
      curve: curveWith({
        9: { dark: 0.8, light: 0.81 },
        10: { dark: 0.84, light: 0.77 },
        11: { dark: 0.81, light: 0.46 },
      }),
      hue: 70,
      ink: { light: "dark" },
    },
    blue: { chroma: 0.12, curve: curveWith({ 11: { light: 0.46 } }), hue: 245 },
    /** A warm grey for the main action, focus and selection: near ivory on the dark page with dark text on it, a deep
     * umber grey on the light one. It carries no hue a picture would have to compete with. */
    brand: {
      chroma: 0.022,
      curve: curveWith({
        8: { dark: 0.6, light: 0.6 },
        9: { dark: 0.86, light: 0.32 },
        10: { dark: 0.9, light: 0.27 },
        11: { dark: 0.86, light: 0.4 },
      }),
      hue: 70,
    },
    green: { chroma: 0.12, curve: curveWith({ 11: { light: 0.45 } }), hue: 152 },
    /** Surfaces, borders and text: a near-neutral with the faintest warm bias. */
    neutral: { chroma: 0.008, curve: neutral, hue: 75 },
    red: { chroma: 0.17, curve, hue: 27 },
  },
  motion: { control: "140ms", panel: "200ms", popup: "140ms" },
  name: "gallery",
  overlay: 0.8,
  /** Past step 10 in light mode and dark, where the ramp has no step left for a fill. */
  pressed: { dark: 0.94, hue: "brand", light: 0.22 },
  /** Gentle corners, enough to soften a card without rounding a picture's frame into a button. */
  radius: { base: "0.25rem", scale: { lg: 1.5, md: 1, sm: 0.5, xl: 2 } },
  /** Shadows in a warm umber in light mode, and black in dark mode, where the steps of lightness carry the elevation. */
  shadows: {
    dark: {
      floating: "0 12px 32px -8px oklch(0 0 0 / 0.7), 0 2px 8px -2px oklch(0 0 0 / 0.5)",
      raised: "0 1px 2px 0 oklch(0 0 0 / 0.5)",
    },
    light: {
      floating: "0 12px 32px -8px oklch(0.3 0.02 70 / 0.2), 0 2px 8px -2px oklch(0 0 0 / 0.1)",
      raised: "0 1px 2px 0 oklch(0.3 0.02 70 / 0.1)",
    },
  },
  signed: {
    gain: { dark: 0.86, hue: "green", light: 0.44 },
    loss: { dark: 0.75, hue: "red", light: 0.335 },
  },
  /** The compact density shrinks the layout's gaps and paddings by a quarter; a control's own lengths are `controls`. */
  spacing: { comfortable: "0.25rem", compact: "0.1875rem" },
  /** Dark mode lifts each surface by lightness from the near-black page; light mode lifts cards above the paper. */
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
      background: 1,
      card: 2,
      muted: 3,
      popover: 1,
      secondary: 4,
      secondaryActive: 6,
      secondaryHover: 5,
      sidebar: 1,
      sidebarAccent: 4,
    },
  },
  /** Each density's table row heights: a table's `density` picks one. */
  tableRows: {
    comfortable: { condensed: 28, default: 36, relaxed: 44 },
    compact: { condensed: 24, default: 32, relaxed: 40 },
  },
  /** A step roomier than the default's: 16-pixel body text, `text-sm`, 14 in dense labels, and display sizes that run
   * to 72 pixels for a title over a picture. */
  type: {
    "2xs": { letterSpacing: "0em", lineHeight: "1rem", size: "0.75rem" },
    xs: { letterSpacing: "-0.006em", lineHeight: "1.25rem", size: "0.875rem" },
    sm: { letterSpacing: "-0.011em", lineHeight: "1.625rem", size: "1rem" },
    base: { letterSpacing: "-0.014em", lineHeight: "1.75rem", size: "1.125rem" },
    lg: { letterSpacing: "-0.017em", lineHeight: "1.875rem", size: "1.25rem" },
    xl: { letterSpacing: "-0.019em", lineHeight: "2rem", size: "1.5rem" },
    "2xl": { letterSpacing: "-0.021em", lineHeight: "2.375rem", size: "1.875rem" },
    "3xl": { letterSpacing: "-0.022em", lineHeight: "2.75rem", size: "2.25rem" },
    "4xl": { letterSpacing: "-0.022em", lineHeight: "3.25rem", size: "2.75rem" },
    "5xl": { letterSpacing: "-0.022em", lineHeight: "3.75rem", size: "3.5rem" },
    "6xl": { letterSpacing: "-0.022em", lineHeight: "4.75rem", size: "4.5rem" },
  },
});

export { theme };
