/* MetricStrip's classes, apart from metric-strip.tsx since a component file exports only components; the package never
 * exports them. */

import { cva } from "#vendor/cva/cva.ts";

/** A metric's value by the strip's `size`: `default` a step under StatCard's figure, `sm` for a strip inside a card or
 * a detail's header. */
const metricStripVariants = cva("font-(--font-weight-heading) tracking-heading tabular-nums", {
  variants: {
    size: {
      default: "text-xl",
      sm: "text-base",
    },
  },
  defaultVariants: {
    size: "default",
  },
});

export { metricStripVariants };
