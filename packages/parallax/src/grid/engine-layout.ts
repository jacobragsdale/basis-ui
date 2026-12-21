/* The layout a grid's view sends the engine: the grid's own, with what the grid shows by default filled in, which the
 * app's layout and its `onLayoutChange` never hold. */

import type { Layout, LayoutInput } from "#layout/layout.ts";

import { withMeasureTitles } from "./names.ts";

/** The layout as the engine computes the grid from it: each measure titled by its readable name, and the row key's
 * digits not grouped, unless the layout formats that column, since a key is read and searched for whole. */
function engineLayout(layout: Layout, rowKey: string | undefined): LayoutInput {
  return {
    ...layout,
    formats:
      rowKey === undefined ? layout.formats : { [rowKey]: { thousands: false }, ...layout.formats },
    titles: withMeasureTitles(layout),
  };
}

export { engineLayout };
