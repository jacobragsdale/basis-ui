/* A theme for the tests that draw or measure without a page to read one from. */

import type { ChartColors, Theme } from "#theme/read.ts";

const series = 8;
const steps = 9;
const redSteps = 5;

/** `count` colours apart from one another and from `other`'s: `#0100ff`, `#0200ff` and so on for `00ff`. */
function colorsOf(count: number, other: string): readonly string[] {
  return Array.from({ length: count }, (_color, index) => `#0${String(index + 1)}${other}`);
}

const colors: ChartColors = {
  down: "#cc0000",
  middle: "#dddddd",
  negativeRamp: colorsOf(redSteps, "ee00"),
  ramp: colorsOf(steps, "00ee"),
  series: colorsOf(series, "0077"),
  up: "#00cc00",
};

const theme: Theme = {
  accent: "#0055aa",
  background: "#ffffff",
  barRadius: 2,
  borderColor: "#cccccc",
  cellPadding: 13,
  chromeBackground: "#eeeeee",
  colors,
  columnBorder: "#eeeeef",
  controlBorder: "#888888",
  controlHover: "#eeeef0",
  font: "14px monospace",
  fontFamily: "monospace",
  fontLoaded: true,
  foreground: "#111111",
  gridline: "#eeeef1",
  headerForeground: "#333333",
  headerHeight: 36,
  highlight: "#ffee88",
  iconSize: 16,
  info: "#0000cc",
  infoSubtle: "#ddddff",
  inks: { dark: "#111111", light: "#ffffff" },
  lineHeightSmall: 16,
  muted: "#666666",
  negative: "#cc0000",
  negativeSubtle: "#ffdddd",
  onAccent: "#ffffff",
  positive: "#00cc00",
  positiveSubtle: "#ddffdd",
  rowHeight: 32,
  rowHover: "#f0f4ff",
  selectionBackground: "#ddeeff",
  selectionWidth: 2,
  smallFont: "12px monospace",
  stripe: "#fafafa",
  strongFont: "600 14px monospace",
  totalBorder: "#bbbbbb",
  tracking: "0px",
  warning: "#aa7700",
  warningSubtle: "#ffeecc",
};

export { colors, theme };
