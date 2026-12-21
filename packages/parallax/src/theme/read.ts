/* Reading the tokens in effect for an element, as a canvas draws with them. */

import { mapValues } from "@basis/ui/utils";

import { sameValue } from "#react/same-value.ts";

import { chartColors } from "./charts.ts";
import { pixels } from "./lengths.ts";
import type { ChartColors } from "./charts.ts";
import { tokenNames } from "./define.ts";
import { specs } from "./tokens.ts";
import type { ResolvedScheme, TokenSpec } from "./kinds.ts";
import type { TokenName } from "./tokens.ts";

/** The tokens in effect for one component, as the canvas draws with them, with `font` made of the size and the
 * family, and whether that font had loaded when they were read. */
type Theme = Readonly<Record<TokenName, string>> & {
  readonly font: string;
  /** `letterSpacing` in pixels of `fontSize`, as a canvas's `letterSpacing` takes it. */
  readonly tracking: string;
  /** Whether `font`'s face had loaded. A canvas draws and measures in a fallback face until it has, so text measured
   * before it loaded is measured again once it has. */
  readonly fontLoaded: boolean;
};

/** A token's default as a plain value, for drawing before the stylesheet applies: a default derived from other tokens
 * gives the value it registers with, which is the light scheme's. */
function plain(entry: TokenSpec, scheme: ResolvedScheme): string {
  return entry.initial ?? entry[scheme];
}

/** Whether `font`'s face has loaded in `fonts`, starting to load it if not. The watcher of the page reads the tokens
 * again when it arrives. */
function loaded(fonts: FontFaceSet, font: string): boolean {
  if (fonts.check(font, "0")) {
    return true;
  }
  fonts.load(font, "0").catch(() => {
    // A face that fails to load leaves the fallback, which the canvas already draws in.
  });
  return false;
}

/** A letter spacing as CSS writes one: its number and its unit. */
const spacing = /^(?<amount>[+-]?(?:\d+\.?\d*|\.\d+))(?<unit>rem|em|px)$/iu;

/** A root font size, as browsers start with, for a `rem` of a root whose size cannot be read. */
const defaultRootPx = 16;

/** The pixels in one of a letter spacing's `unit`: an `em` of `fontSize`, a `rem` of `rootFontSize`. */
function unitPixels(unit: string | undefined, fontSize: string, rootFontSize: string): number {
  switch (unit?.toLowerCase() ?? "") {
    case "em": {
      return pixels(fontSize, 0);
    }
    case "rem": {
      return pixels(rootFontSize, defaultRootPx);
    }
    case "px": {
      return 1;
    }
    default: {
      return 0;
    }
  }
}

/** A letter spacing as CSS writes one, `-0.006em`, `-0.01rem` or `0.5px`, in pixels of text `fontSize` high, a `rem`
 * of the page's `rootFontSize`; none for any other, such as `normal`. */
function trackingOf(letterSpacing: string, fontSize: string, rootFontSize = "16px"): string {
  const groups = spacing.exec(letterSpacing.trim())?.groups;
  const amount = Number(groups?.["amount"] ?? 0);
  return `${String(amount * unitPixels(groups?.["unit"], fontSize, rootFontSize))}px`;
}

/** A theme of every token, from a value for each, and whether its font has loaded in `fonts`, which starts loading
 * it if not: a canvas never asks for a face until it draws, and a face asked for by the first frame arrives after it.
 * Without `fonts`, the font counts as loaded. */
function themeOf(
  value: (name: TokenName) => string,
  fonts?: FontFaceSet,
  rootFontSize?: string,
): Theme {
  const tokens = mapValues(specs, (_spec, name) => value(name));
  const font = `${tokens.fontSize} ${tokens.fontFamily}`;
  const tracking = trackingOf(tokens.letterSpacing, tokens.fontSize, rootFontSize);
  return { ...tokens, font, fontLoaded: fonts === undefined || loaded(fonts, font), tracking };
}

/** The defaults of a scheme as plain values, as `readTheme` returns them before the stylesheet applies. */
function defaultTheme(scheme: ResolvedScheme): Theme {
  return themeOf((name) => plain(specs[name], scheme));
}

/** The scheme `element` is drawn in, from the nearest host's `data-px-scheme`. */
function schemeOf(element: Element): ResolvedScheme {
  return element.closest<HTMLElement>("[data-px-scheme]")?.dataset["pxScheme"] === "dark"
    ? "dark"
    : "light";
}

/** Whether `element`'s window is in OS forced-colors mode (Windows High Contrast). */
function isForcedColors(element: Element): boolean {
  return element.ownerDocument.defaultView?.matchMedia("(forced-colors: active)").matches ?? false;
}

/** System colour tokens applied to Canvas 2D surfaces under Windows High Contrast so grids and charts stay legible. */
const forcedColorOverrides: Partial<Record<TokenName, string>> = {
  accent: "Highlight",
  background: "Canvas",
  borderColor: "CanvasText",
  darkInk: "Canvas",
  foreground: "CanvasText",
  groupBackground: "Canvas",
  headerBackground: "Canvas",
  headerForeground: "CanvasText",
  lightInk: "CanvasText",
  muted: "GrayText",
  selectionBorder: "Highlight",
  totalBackground: "Canvas",
};

/** Reads the tokens in effect for `element`, a host or an element inside one, from its computed style, which a reader
 * of its colours too reads once for both. */
function readTheme(element: Element, style = getComputedStyle(element)): Theme {
  const scheme = schemeOf(element);
  const { documentElement, fonts } = element.ownerDocument;
  const forced = isForcedColors(element);
  return themeOf(
    (name) => {
      const override = forced ? forcedColorOverrides[name] : undefined;
      if (override !== undefined) {
        return override;
      }
      const entry = specs[name];
      const value = style.getPropertyValue(`--_px-${entry.property}`).trim();
      return value === "" ? plain(entry, scheme) : value;
    },
    fonts,
    getComputedStyle(documentElement).fontSize,
  );
}

/** Reads the chart colours in effect for `element`, falling back to its scheme's defaults. */
function readChartColors(element: Element, style = getComputedStyle(element)): ChartColors {
  const fallback = chartColors[schemeOf(element)];
  const read = (property: string, otherwise: string): string => {
    const value = style.getPropertyValue(`--_px-${property}`).trim();
    return value === "" ? otherwise : value;
  };
  const list = (name: string, values: readonly string[]): readonly string[] =>
    values.map((value, index) => read(`${name}-${String(index + 1)}`, value));
  return {
    down: read("down", fallback.down),
    middle: read("middle", fallback.middle),
    negativeRamp: list("negative-ramp", fallback.negativeRamp),
    ramp: list("ramp", fallback.ramp),
    series: list("series", fallback.series),
    up: read("up", fallback.up),
  };
}

/** Whether two sets of tokens are the same, so that a change that alters none redraws nothing. */
function sameTheme(first: Theme, second: Theme): boolean {
  return (
    first.font === second.font &&
    first.fontLoaded === second.fontLoaded &&
    tokenNames.every((name) => first[name] === second[name])
  );
}

/** Whether two sets of chart colours are the same. */
function sameChartColors(first: ChartColors, second: ChartColors): boolean {
  return sameValue(first, second);
}

/** A grid's theme: the tokens, and the charts' colours, whose scales a heat cell draws with. */
type GridTheme = Theme & { readonly colors: ChartColors };

/** Whether two grid themes are the same, tokens and colours. */
function sameGridTheme(first: GridTheme, second: GridTheme): boolean {
  return sameTheme(first, second) && sameChartColors(first.colors, second.colors);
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

export {
  defaultTheme,
  measuresDiffer,
  readChartColors,
  readTheme,
  sameChartColors,
  sameGridTheme,
  sameTheme,
  trackingOf,
};
export type { GridTheme, Theme };
