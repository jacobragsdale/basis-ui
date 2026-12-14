/* Skeleton, from shadcn's Base UI source: a muted block that stands in for content while it loads, with a `circle`
 * variant for round content such as an avatar. */

import { cn } from "cn";
import type { ComponentProps, ReactElement } from "react";

import type { VariantProps } from "#vendor/cva/cva.ts";

import { cva } from "#vendor/cva/cva.ts";

/** Skeleton's shape. shadcn draws a round placeholder, as for an avatar, with `className="rounded-full"`, which
 * `shadcn/no-restyle` rejects in an app, so the circle is a variant here. It holds still, where shadcn's pulses: a
 * page of skeletons that pulse, such as a loading table, sends a Citrix desktop's screen changes for as long as it
 * loads. */
const skeletonVariants = cva("bg-muted", {
  variants: {
    variant: {
      default: "rounded-md",
      circle: "rounded-full",
    },
  },
  defaultVariants: {
    variant: "default",
  },
});
/** A placeholder block. `className` gives it the size of what it stands for, such as `h-4 w-32`, or `size-8` with
 * `variant="circle"` for an avatar.
 *
 * @use For content still loading, in the shape of what will show. For a query, QueryState shows one itself; for an
 * action under way, use Spinner.
 * @see QueryState, Spinner, Card
 *
 * @example
 * ```tsx
 * import { Skeleton } from "@basis/ui";
 *
 * <Skeleton className="h-4 w-32" />;
 * ```
 */
function Skeleton({
  className,
  variant = "default",
  ...props
}: ComponentProps<"div"> & VariantProps<typeof skeletonVariants>): ReactElement {
  return (
    <div
      data-slot="skeleton"
      data-variant={variant}
      className={cn(skeletonVariants({ variant }), className)}
      {...props}
    />
  );
}

export { Skeleton };
