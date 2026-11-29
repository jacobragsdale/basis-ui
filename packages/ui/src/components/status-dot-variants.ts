/* StatusDot's classes. They live apart from status-dot.tsx so that another component, such as Timeline, can draw with
 * them, since a component file exports only components; the package never exports them. */

import { cva } from "#vendor/cva/cva.ts";

/** The dot's colour by its status: each status's text token, step 11, drawn whole, which holds 3:1 on every surface as
 * a mark must; `neutral` takes the muted text's colour. Its size is the spacing scale's `2`, 6 px in the compact
 * density and 8 px in the comfortable. */
const statusDotVariants = cva("inline-block size-2 shrink-0 rounded-full", {
  variants: {
    variant: {
      neutral: "bg-muted-foreground",
      success: "bg-success",
      warning: "bg-warning",
      info: "bg-info",
      destructive: "bg-destructive",
    },
  },
  defaultVariants: {
    variant: "neutral",
  },
});

export { statusDotVariants };
