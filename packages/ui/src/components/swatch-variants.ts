/* Swatch's classes. They live apart from swatch.tsx because a component file exports only components; the package
 * never exports them. */

import { cva } from "#vendor/cva/cva.ts";

/** Swatch's size, and its shape: a round chip, or a bar that fills its width, as in a row of a palette. */
const swatchVariants = cva(
  "inline-block shrink-0 bg-(--swatch-colour) ring-1 ring-edge outline-none focus-visible:outline-solid focus-visible:outline focus-visible:outline-offset-(--focus-offset) focus-visible:outline-ring",
  {
    variants: {
      shape: {
        round: "rounded-full",
        bar: "w-full rounded-sm",
      },
      size: {
        sm: "h-6 min-w-6",
        md: "h-8 min-w-8",
        lg: "h-12 min-w-12",
      },
    },
    defaultVariants: {
      shape: "round",
      size: "md",
    },
  },
);

export { swatchVariants };
