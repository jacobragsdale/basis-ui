// Written by `vp run @basis/ui#theme` from @basis/ui's ink theme; do not edit it by hand. The colours charts
// draw data with, beside the tokens they share with the grid: the theme's `chart-1` to `chart-8`, `gain` and
// `loss`, the sequential scale, and the diverging scale's midpoint and red arm. The `basis` theme reads those tokens
// live from the page; these are what a canvas draws before the stylesheet applies.

import type { ResolvedScheme } from "./kinds.ts";

/** The colours charts draw data with. */
interface ChartColors {
  /** Categorical slots, assigned to series in this order and never cycled. */
  readonly series: readonly string[];
  /** Candles that close above their open, drawn hollow. */
  readonly up: string;
  /** Candles that close below their open, drawn filled. */
  readonly down: string;
  /** A sequential ramp from near zero to the most, for densities and heatmaps. */
  readonly ramp: readonly string[];
  /** The neutral midpoint, and the negative arm from it, when a heatmap's values take both signs. */
  readonly middle: string;
  readonly negativeRamp: readonly string[];
}

/** Chart colours by scheme: a categorical order checked for colour-vision deficiency on each scheme's surface. */
const chartColors: Readonly<Record<ResolvedScheme, ChartColors>> = {
  dark: {
    down: "oklch(0.75 0.1505 25)",
    middle: "oklch(0.347 0.0361 253)",
    negativeRamp: [
      "oklch(0.42 0.1703 25)",
      "oklch(0.52 0.21 25)",
      "oklch(0.62 0.21 25)",
      "oklch(0.72 0.1742 25)",
      "oklch(0.82 0.1008 25)",
    ],
    ramp: [
      "oklch(0.27 0.0598 238)",
      "oklch(0.34 0.0754 238)",
      "oklch(0.41 0.0909 238)",
      "oklch(0.48 0.1064 238)",
      "oklch(0.55 0.1219 238)",
      "oklch(0.62 0.1374 238)",
      "oklch(0.69 0.14 238)",
      "oklch(0.76 0.14 238)",
      "oklch(0.83 0.0966 238)",
    ],
    series: [
      "#59b8eb",
      "#d54f00",
      "#2fa172",
      "#c68610",
      "#008300",
      "#d04782",
      "#7466d6",
      "#e96865",
    ],
    up: "oklch(0.86 0.16 152)",
  },
  light: {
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
    series: [
      "#007abb",
      "#ea5e4c",
      "#1c9a83",
      "#c17c00",
      "#017c00",
      "#c36d9d",
      "#5443a1",
      "#c31721",
    ],
    up: "oklch(0.45 0.1184 152)",
  },
};

export { chartColors };
export type { ChartColors };
