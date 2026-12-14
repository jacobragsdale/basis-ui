/* StatusDot: a status as a small dot in its colour, beside its label or named by an `aria-label`, for a dense row
 * where a Badge would take too much width. The dot is never the only way the status is told: it carries a visible
 * label, or a name a screen reader reads, and the type requires one of them. */

import { cn } from "cn";
import type { ComponentProps, ReactElement, ReactNode } from "react";

import type { VariantProps } from "#vendor/cva/cva.ts";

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
type StatusDotBase = Omit<ComponentProps<"span">, "children" | "aria-label"> &
  VariantProps<typeof statusDotVariants>;

/** A dot with its label beside it, which names the status to everyone. */
interface LabelledStatusDot extends StatusDotBase {
  /** The status's label, shown beside the dot, such as "Settled". */
  readonly children: ReactNode;
  readonly "aria-label"?: undefined;
}

/** A dot alone, named for a screen reader; its row's text or a column's heading says the rest. */
interface NamedStatusDot extends StatusDotBase {
  readonly children?: undefined;
  /** The status's name, read by a screen reader, such as "Settled", where no label is shown. */
  readonly "aria-label": string;
}

type StatusDotProps = LabelledStatusDot | NamedStatusDot;

/** A status shown as a small dot in its colour, with its label beside it or an `aria-label` that names it.
 *
 * @use For a row's state where a Badge is too wide, such as a trade's status in a dense table, a list or a Timeline.
 * For a status that should stand out, use Badge; for a message, Alert.
 * @see Badge, Timeline, Table, DataTable
 *
 * @example
 * ```tsx
 * import { StatusDot } from "@basis/ui";
 *
 * <>
 *   <StatusDot variant="success">Settled</StatusDot>
 *   <StatusDot variant="warning" aria-label="Pending allocation" />
 * </>;
 * ```
 */
function StatusDot({
  variant = "neutral",
  children,
  className,
  ...props
}: StatusDotProps): ReactElement {
  if (children === undefined) {
    return (
      <span
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a dot drawn by CSS cannot be an <img>; role="img" lets its aria-label name it.
        role="img"
        data-slot="status-dot"
        data-variant={variant}
        className={cn(statusDotVariants({ variant }), className)}
        {...props}
      />
    );
  }
  return (
    <span
      data-slot="status-dot"
      data-variant={variant}
      className={cn("inline-flex items-center gap-1.5", className)}
      {...props}
    >
      <span aria-hidden="true" className={statusDotVariants({ variant })} />
      {children}
    </span>
  );
}

export { StatusDot };
export type { StatusDotProps };
