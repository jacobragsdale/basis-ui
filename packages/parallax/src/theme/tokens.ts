/* What the canvases draw with: every colour, font and size, each named after its part in a grid or a chart and given
 * as one of `@basis/ui`'s own variables, so a canvas looks like the components beside it and follows the page's mode
 * and density as they do.
 *
 * CSS works each one out. A component's element carries `data-px-scheme`, and on it the stylesheet below declares
 * `--px-accent` and the rest. Colours and lengths are registered with `@property`, so `getComputedStyle` returns a
 * concrete colour or length for a canvas to draw with, even when the value is a `color-mix()`, a `calc()` or a `var()`.
 *
 * Text takes `--font-num`, the theme's face with tabular figures on, since a canvas cannot ask for them, so a column of
 * numbers lines up. Cells and headers are as large as the DOM's `text-sm`, a table's; axes and labels as `text-xs`. A
 * row is as tall as a control of the medium size, whose text is `text-sm` too, so a control fits in a row; the header is
 * as tall as a large control. */

import { keys } from "@basis/ui/utils";

/** The page's mode, as a canvas draws it. */
type Scheme = "light" | "dark";

/** One token: how it is registered, its value in CSS, and a plain value for drawing without a stylesheet, as a test in
 * Node does. */
interface Token {
  /** A colour and a length are registered, so they compute to concrete values. Text, such as a font's family or a letter
   * spacing in `em` of the text's own size, is read as it is written. */
  readonly syntax: "color" | "length" | "text";
  readonly value: string | Readonly<Record<Scheme, string>>;
  readonly plain: string;
}

function color(value: Token["value"], plain: string): Token {
  return { plain, syntax: "color", value };
}

function length(value: string, plain: string): Token {
  return { plain, syntax: "length", value };
}

function text(value: string, plain = value): Token {
  return { plain, syntax: "text", value };
}

/** `percent` of a colour over the background, which is the card's. */
function over(variable: string, percent: number): string {
  return `color-mix(in srgb, var(--${variable}) ${String(percent)}%, var(--card))`;
}

/** The text's colour at `light` or `dark` percent over the background. */
function shade(light: number, dark: number, plain: string): Token {
  const ink = "card-foreground";
  return color({ dark: over(ink, dark), light: over(ink, light) }, plain);
}

const tokens = {
  /** The focused cell, links, and the drop target of a drag. */
  accent: color("var(--primary)", "#2563eb"),
  background: color("var(--card)", "#ffffff"),
  /** The rounded data end of a bar or a column. */
  barRadius: length("var(--radius-sm)", "4px"),
  /** Lines between parts. */
  borderColor: color("var(--border)", "#e1e2e5"),
  /** Between a cell's edge and its text. */
  cellPadding: length("var(--control-md-inset)", "8px"),
  chromeBackground: color("var(--muted)", "#f8f8f9"),
  /** Between the grid's columns. */
  columnBorder: shade(7, 9, "#eeeeef"),
  controlBackground: color("var(--card)", "#ffffff"),
  controlBorder: color("var(--input)", "#d2d3d6"),
  controlHover: shade(6, 9, "#f0f0f1"),
  /** The two inks a label painted on a bar or a slice takes, whichever has the more contrast with its colour: the card's
   * colour and its text's, whose light one is the mode's. */
  darkInk: color({ dark: "var(--card)", light: "var(--card-foreground)" }, "#111827"),
  fontFamily: text("var(--font-num)", "system-ui, -apple-system, 'Segoe UI', sans-serif"),
  fontSize: length("var(--text-sm)", "13px"),
  /** A chart's axis labels, legends and data labels. */
  fontSizeSmall: length("var(--text-xs)", "12px"),
  foreground: color("var(--card-foreground)", "#1d2330"),
  /** A chart's gridlines, fainter than its axis. */
  gridline: shade(8, 11, "#ebebec"),
  /** Behind a group's row in a grouped grid; a pivot's groups keep the stripes. */
  groupBackground: color("var(--muted)", "#f8f8f9"),
  groupFontWeight: text("600"),
  headerBackground: color("var(--muted)", "#f8f8f9"),
  headerBorder: color("var(--border)", "#e1e2e5"),
  headerFontWeight: text("600"),
  headerForeground: shade(85, 85, "#3c414e"),
  headerHeight: length("var(--control-lg-height)", "30px"),
  /** Behind text that matches a search. */
  highlight: color("var(--highlight)", "#ffe58a"),
  /** The grid's header's icons: the funnel, the pin and a measure's chevron. */
  iconSize: length("var(--control-md-icon)", "14px"),
  /** How far each level of a group column's tree is indented. */
  indent: length("14px", "14px"),
  info: color("var(--info)", "#0969da"),
  infoSubtle: color("var(--info-subtle)", "#ddf4ff"),
  /** The letter spacing of the grid's text, so its digits are as wide as the DOM's numbers of the same size. */
  letterSpacing: text("var(--text-sm--letter-spacing)", "0em"),
  lightInk: color({ dark: "var(--card-foreground)", light: "var(--card)" }, "#ffffff"),
  /** A line of the small text: how far apart a label's lines sit, and the room a label takes where labels stack. */
  lineHeightSmall: length("calc(var(--text-xs) * var(--text-xs--line-height))", "16px"),
  /** A series' line in a line or area chart. */
  lineWidth: length("2px", "2px"),
  muted: color("var(--muted-foreground)", "#667085"),
  /** A loss's ink, as `positive` is a gain's: a badge's, a data bar's and a rule's. */
  negative: color("var(--loss)", "#b42318"),
  /** Each tone's tint, behind a badge's text and a rule's fill. */
  negativeSubtle: color("var(--destructive-subtle)", "#ffebe9"),
  /** Text on the accent. */
  onAccent: color("var(--primary-foreground)", "#ffffff"),
  positive: color("var(--gain)", "#1a7f37"),
  positiveSubtle: color("var(--success-subtle)", "#dafbe1"),
  /** Between the grid's rows, where the stripes are enough. */
  rowBorder: color("transparent", "transparent"),
  rowHeight: length("var(--control-md-height)", "24px"),
  /** Behind the row under the pointer. */
  rowHover: color({ dark: over("primary", 10), light: over("primary", 6) }, "#f1f5fe"),
  selectionBackground: color("var(--selection)", "rgba(37, 99, 235, 0.12)"),
  selectionBorder: color("var(--primary)", "#2563eb"),
  /** The focused cell's ring: its corners' radius, and its width. */
  selectionRadius: length("2px", "2px"),
  selectionWidth: length("var(--focus-width)", "2px"),
  /** Behind every other row. */
  stripe: shade(2, 3, "#fafafb"),
  totalBackground: color("var(--muted)", "#f8f8f9"),
  /** Over the grid's totals row. */
  totalBorder: shade(22, 26, "#cbccd0"),
  totalFontWeight: text("600"),
  /** The grand total's label in a pivot. */
  totalForeground: color("var(--primary)", "#2563eb"),
  warning: color("var(--warning)", "#9a6700"),
  warningSubtle: color("var(--warning-subtle)", "#fff8c5"),
} as const satisfies Readonly<Record<string, Token>>;

type TokenName = keyof typeof tokens;

/** The colours charts draw data with. */
interface ChartColors {
  /** Categorical slots, assigned to series in this order and never cycled. */
  readonly series: readonly string[];
  /** A waterfall's rising steps, and its falling ones. */
  readonly up: string;
  readonly down: string;
  /** A sequential ramp from near zero to the most, for densities and heatmaps. */
  readonly ramp: readonly string[];
  /** The neutral midpoint, and the negative arm out from it, when a heatmap's values take both signs. */
  readonly middle: string;
  readonly negativeRamp: readonly string[];
}

/** Each chart colour's variable in `@basis/ui`'s theme: `chart-1` to `chart-8` in order, gains and losses, the
 * sequential scale, and the diverging scale's midpoint and red arm. */
const chartVariables: ChartColors = {
  down: "loss",
  middle: "div-6",
  negativeRamp: ["div-7", "div-8", "div-9", "div-10", "div-11"],
  ramp: ["seq-1", "seq-2", "seq-3", "seq-4", "seq-5", "seq-6", "seq-7", "seq-8", "seq-9"],
  series: ["chart-1", "chart-2", "chart-3", "chart-4", "chart-5", "chart-6", "chart-7", "chart-8"],
  up: "gain",
};

/** The chart colours for drawing without a stylesheet: the theme's in light mode, which a test holds them to. */
const plainChartColors: ChartColors = {
  down: "oklch(0.345 0.1398 25)",
  middle: "oklch(0.92 0.0133 253)",
  negativeRamp: [
    "oklch(0.82 0.1008 25)",
    "oklch(0.72 0.1742 25)",
    "oklch(0.62 0.21 25)",
    "oklch(0.52 0.21 25)",
    "oklch(0.42 0.1703 25)",
  ],
  ramp: [
    "oklch(0.93 0.0383 238)",
    "oklch(0.86 0.0786 238)",
    "oklch(0.79 0.1211 238)",
    "oklch(0.72 0.14 238)",
    "oklch(0.65 0.14 238)",
    "oklch(0.58 0.1286 238)",
    "oklch(0.51 0.1131 238)",
    "oklch(0.44 0.0975 238)",
    "oklch(0.37 0.082 238)",
  ],
  series: ["#007abb", "#ea5e4c", "#1c9a83", "#c17c00", "#017c00", "#c36d9d", "#5443a1", "#c31721"],
  up: "oklch(0.45 0.1184 152)",
};

/** Chart colours made by calling `make` with each one's variable and its plain value. */
function mapChartColors(make: (variable: string, plain: string) => string): ChartColors {
  const list = (key: "negativeRamp" | "ramp" | "series"): readonly string[] =>
    chartVariables[key].map((variable, index) =>
      make(variable, plainChartColors[key][index] ?? ""),
    );
  return {
    down: make(chartVariables.down, plainChartColors.down),
    middle: make(chartVariables.middle, plainChartColors.middle),
    negativeRamp: list("negativeRamp"),
    ramp: list("ramp"),
    series: list("series"),
    up: make(chartVariables.up, plainChartColors.up),
  };
}

/** The property that holds a token on an element, such as `--px-font-size` for `fontSize`. */
function propertyOf(name: string): string {
  return `--px-${name.replaceAll(/[A-Z]/gu, (letter) => `-${letter.toLowerCase()}`)}`;
}

/** Every token the stylesheet declares, with its property: the charts' colours take their variables' names. */
function declared(): readonly (readonly [property: string, token: Token])[] {
  const charts: (readonly [string, Token])[] = [];
  mapChartColors((variable, plain) => {
    charts.push([propertyOf(variable), color(`var(--${variable})`, plain)]);
    return variable;
  });
  return [...keys(tokens).map((name) => [propertyOf(name), tokens[name]] as const), ...charts];
}

/** The stylesheet that registers the tokens and declares them on every element with `data-px-scheme`. It is in a cascade
 * layer of its own, so a rule outside one wins. The scheme also picks the native scrollbars' and controls' colours. */
function stylesheet(): string {
  const all = declared();
  const registered = all
    .filter(([, { syntax }]) => syntax !== "text")
    .map(
      ([property, { plain, syntax }]) =>
        `@property ${property} { syntax: "<${syntax}>"; inherits: true; initial-value: ${plain}; }`,
    );
  const rule = (scheme: Scheme): string => {
    const lines = all.map(
      ([property, { value }]) =>
        `${property}: ${typeof value === "string" ? value : value[scheme]};`,
    );
    const thumb = over("card-foreground", scheme === "dark" ? 30 : 25);
    const native = `color-scheme: ${scheme}; accent-color: var(--primary); scrollbar-color: ${thumb} transparent;`;
    return `[data-px-scheme="${scheme}"] { ${native} ${lines.join(" ")} }`;
  };
  return [...registered, `@layer parallax { ${rule("light")} ${rule("dark")} }`].join("\n");
}

const tokenStyles = stylesheet();

/** Adds the tokens' stylesheet to a document once. */
function installTokenStyles(document: Document): void {
  const id = "px-tokens";
  if (document.querySelector(`#${id}`) === null) {
    const style = document.createElement("style");
    style.id = id;
    style.textContent = tokenStyles;
    document.head.append(style);
  }
}

export { installTokenStyles, mapChartColors, plainChartColors, propertyOf, tokens, tokenStyles };
export type { ChartColors, Scheme, TokenName };
