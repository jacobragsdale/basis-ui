/* What a canvas draws with, read from the page: `@basis/ui`'s theme, resolved for one element. Colours are read from
 * the theme's own variables, as `theme.css` declares them for the mode. Its lengths are in `rem` and `calc()`, so
 * `styles.css` registers the ones a canvas uses, and a computed style gives those in pixels. */

import { mapValues } from "@basis/ui/utils";

import { sameValue } from "#react/same-value.ts";

/** The theme's variable for each colour. */
const colorVariables = {
  accent: "--primary",
  background: "--card",
  borderColor: "--border",
  /** Behind the header, the totals row and a grouped grid's group rows. */
  chromeBackground: "--muted",
  controlBorder: "--input",
  foreground: "--card-foreground",
  highlight: "--highlight",
  info: "--info",
  infoSubtle: "--info-subtle",
  muted: "--muted-foreground",
  negative: "--loss",
  negativeSubtle: "--destructive-subtle",
  onAccent: "--primary-foreground",
  positive: "--gain",
  positiveSubtle: "--success-subtle",
  selectionBackground: "--selection",
  warning: "--warning",
  warningSubtle: "--warning-subtle",
} as const;

/** Colours mixed into the background: which, and its percentage in light mode and in dark. */
const tints = {
  columnBorder: ["foreground", 7, 9],
  controlHover: ["foreground", 6, 9],
  /** A chart's gridlines, fainter than its axis. */
  gridline: ["foreground", 8, 11],
  headerForeground: ["foreground", 85, 85],
  rowHover: ["accent", 6, 10],
  /** Behind every other row. */
  stripe: ["foreground", 2, 3],
  /** Over the totals row. */
  totalBorder: ["foreground", 22, 26],
} as const satisfies Readonly<Record<string, readonly ["accent" | "foreground", number, number]>>;

/** The lengths `styles.css` registers. */
const lengthVariables = {
  barRadius: "--px-bar-radius",
  cellPadding: "--px-cell-padding",
  headerHeight: "--px-header-height",
  iconSize: "--px-icon-size",
  /** A line of the small text: how far apart a label's lines sit, and the room a label takes where labels stack. */
  lineHeightSmall: "--px-line-height-small",
  rowHeight: "--px-row-height",
  /** The focused cell's ring. */
  selectionWidth: "--px-selection-width",
} as const;

/** A dark ink and a light one. */
interface Inks {
  readonly light: string;
  readonly dark: string;
}

/** The colours data is drawn in. */
interface ChartColors {
  /** Categorical slots, assigned to series in this order and never cycled. */
  readonly series: readonly string[];
  /** A waterfall's rises and falls. */
  readonly up: string;
  readonly down: string;
  /** A sequential ramp from near zero to the most, for densities and heatmaps. */
  readonly ramp: readonly string[];
  /** The neutral midpoint, and the negative arm from it, when a heatmap's values take both signs. */
  readonly middle: string;
  readonly negativeRamp: readonly string[];
}

/** A colour of the theme's, by its name here. */
type ColorName = keyof typeof colorVariables | keyof typeof tints;

/** What a canvas draws with: colours as CSS colours, lengths in CSS pixels. */
interface Theme
  extends
    Readonly<Record<ColorName, string>>,
    Readonly<Record<keyof typeof lengthVariables, number>> {
  readonly colors: ChartColors;
  /** The inks of a label painted on a bar, a slice or a heat cell. */
  readonly inks: Inks;
  /** Cells' font, the heavier one of headers, groups and totals, and the small one of axes and chart labels. */
  readonly font: string;
  readonly strongFont: string;
  readonly smallFont: string;
  readonly fontFamily: string;
  /** Cells' letter spacing, as a canvas's `letterSpacing` takes it. */
  readonly tracking: string;
  /** Whether `font`'s face had loaded. A canvas draws and measures in a fallback face until it has, so text measured
   * before it loaded is measured again once it has. */
  readonly fontLoaded: boolean;
}

/** The colours Windows' high contrast gives a canvas, which it leaves alone otherwise. */
const forcedColors: Readonly<Partial<Record<keyof typeof colorVariables, string>>> = {
  accent: "Highlight",
  background: "Canvas",
  borderColor: "CanvasText",
  chromeBackground: "Canvas",
  foreground: "CanvasText",
  muted: "GrayText",
  onAccent: "HighlightText",
  selectionBackground: "color-mix(in srgb, Highlight 30%, Canvas)",
};

/** A length in pixels as a computed style gives it, or the browser's own text size on a page without the stylesheet. */
function pixels(value: string): number {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : 16;
}

/** `--name-first` to `--name-last` as `read` gives them. */
function scale(
  read: (name: string) => string,
  name: string,
  [first, last]: readonly [number, number],
): readonly string[] {
  return Array.from({ length: last - first + 1 }, (_step, index) =>
    read(`--${name}-${String(first + index)}`),
  );
}

/** Whether `font`'s face has loaded, starting to load it if not: a canvas never asks for a face until it draws, and a
 * face asked for by the first frame arrives after it. The page's watcher has the theme read again when it arrives. */
function loaded(document: Document, font: string): boolean {
  // A Node DOM, as a test's, has no fonts to load.
  if (!("fonts" in document) || document.fonts.check(font, "0")) {
    return true;
  }
  document.fonts.load(font, "0").catch(() => {
    // A face that fails to load leaves the fallback, which the canvas already draws in.
  });
  return false;
}

/** The fonts of `style`'s element, and its cells' letter spacing, which the theme gives in `em`. */
function fontsOf(
  read: (name: string) => string,
): Pick<Theme, "font" | "fontFamily" | "smallFont" | "strongFont" | "tracking"> {
  const fontFamily = read("--font-num") || "monospace";
  const size = pixels(read("--px-font-size"));
  const font = `${String(size)}px ${fontFamily}`;
  const parsedSpacing = Number.parseFloat(read("--text-sm--letter-spacing"));
  const spacing = Number.isFinite(parsedSpacing) ? parsedSpacing : 0;
  return {
    font,
    fontFamily,
    smallFont: `${String(pixels(read("--px-font-size-small")))}px ${fontFamily}`,
    strongFont: `600 ${font}`,
    tracking: `${String(spacing * size)}px`,
  };
}

/** Reads the theme in effect for `element`, a canvas in a grid or a chart. */
function readTheme(element: Element): Theme {
  const { ownerDocument } = element;
  const style = getComputedStyle(element);
  const read = (name: string): string => style.getPropertyValue(name).trim();
  const matches = (query: string): boolean =>
    ownerDocument.defaultView?.matchMedia(query).matches ?? false;
  const forced = matches("(forced-colors: active)");
  // High contrast has a light or a dark palette of its own, whichever mode the page is in.
  const dark = forced ? matches("(prefers-color-scheme: dark)") : element.closest(".dark") !== null;
  const base = { ...mapValues(colorVariables, read), ...(forced ? forcedColors : {}) };
  const { background, foreground } = base;
  const fonts = fontsOf(read);
  return {
    ...base,
    ...mapValues(
      tints,
      ([color, light, night]) =>
        `color-mix(in srgb, ${base[color]} ${String(dark ? night : light)}%, ${background})`,
    ),
    ...mapValues(lengthVariables, (name) => pixels(read(name))),
    ...fonts,
    colors: {
      down: base.negative,
      middle: read("--div-6"),
      negativeRamp: scale(read, "div", [7, 11]),
      ramp: scale(read, "seq", [1, 9]),
      series: scale(read, "chart", [1, 8]),
      up: base.positive,
    },
    fontLoaded: loaded(ownerDocument, fonts.font),
    inks: dark ? { dark: background, light: foreground } : { dark: foreground, light: background },
  };
}

/** Whether two themes are the same, so that a change that alters neither redraws nothing. */
function sameTheme(first: Theme, second: Theme): boolean {
  return sameValue(first, second);
}

/** Whether two themes fit a column to different widths: a font, its loading, a cell's padding or the header's icons. */
function measuresDiffer(was: Theme, now: Theme): boolean {
  return (
    was.font !== now.font ||
    was.fontLoaded !== now.fontLoaded ||
    was.tracking !== now.tracking ||
    was.cellPadding !== now.cellPadding ||
    was.iconSize !== now.iconSize
  );
}

export { measuresDiffer, readTheme, sameTheme };
export type { ChartColors, ColorName, Inks, Theme };
