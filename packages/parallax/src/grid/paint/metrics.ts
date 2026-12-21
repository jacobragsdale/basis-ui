/* The sizes a grid draws with, in CSS pixels, from its theme. */

import type { Theme } from "#theme/read.ts";

/** The sizes a grid draws with. */
interface Metrics {
  readonly rowPx: number;
  readonly headerPx: number;
  /** Between a cell's edge and its text. */
  readonly padding: number;
  /** Each level of the group column's tree. */
  readonly indent: number;
  /** The header's icons: the funnel, the pin and a measure's chevron. */
  readonly iconPx: number;
  /** The room a header keeps at its right for the funnel that opens the column's menu. */
  readonly funnelPx: number;
  /** The room before a group's label for its expand marker. */
  readonly markerPx: number;
  /** A sort arrow. */
  readonly arrowPx: number;
  /** The focused cell's ring: its width and its corners' radius. */
  readonly ring: { readonly width: number; readonly radius: number };
}

/** Each level of a tree's indent, and the focused cell's corners. */
const indent = 14;
const ringRadius = 2;
/** A sort arrow is drawn at 85 % of the header's icons. */
const arrowShare = 0.85;
/** The marker's gap after the icon. */
const markerGap = 4;

/** The sizes `theme` gives. */
function metricsOf(theme: Theme): Metrics {
  const { cellPadding, headerHeight, iconSize, rowHeight, selectionWidth } = theme;
  return {
    arrowPx: Math.round(iconSize * arrowShare),
    funnelPx: iconSize + cellPadding,
    headerPx: Math.max(1, Math.round(headerHeight)),
    iconPx: iconSize,
    indent,
    markerPx: iconSize + markerGap,
    padding: cellPadding,
    ring: { radius: ringRadius, width: selectionWidth },
    rowPx: Math.max(1, Math.round(rowHeight)),
  };
}

export { metricsOf };
export type { Metrics };
