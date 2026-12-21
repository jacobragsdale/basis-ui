/* The layout a chart's view sends the engine: what the engine computes from, without what only changes the drawing,
 * so hiding a series, a log scale, a reversed axis, the gain colour, a donut's hole, labels or a recorded
 * zoom sends nothing (the zoom goes as the chart window instead). */

import type { Layout } from "#layout/layout.ts";
import { withoutWidths } from "#layout/widths.ts";

import { withPieLimit, withWaterfallRun } from "./source.ts";

/** The layout as the engine computes the chart from it; its JSON is `computedPart`'s. */
function engineLayout(layout: Layout): Layout {
  const limited = withWaterfallRun(withPieLimit(layout) ?? layout);
  if (limited.chart === null) {
    return withoutWidths(limited);
  }
  // oxlint-disable-next-line eslint/no-unused-vars -- what only the drawing reads is left out of what is sent.
  const { reverse_y, reverse_y_right, rising, ...computed } = limited.chart;
  const chart = {
    ...computed,
    donut: true,
    hidden: [],
    horizontal: false,
    labels: true,
    log_y: false,
    range: null,
    stacked: false,
  };
  return { ...withoutWidths(limited), chart };
}

export { engineLayout };
