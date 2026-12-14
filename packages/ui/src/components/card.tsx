/* Card and its parts, from shadcn's Base UI source, with its looks as variants (card-variants.ts): raised, flat or an
 * inset well, and a header that can be a muted band. */

import { cn } from "cn";
import type { ComponentProps, ReactElement } from "react";

import type { VariantProps } from "#vendor/cva/cva.ts";

import { cva } from "#vendor/cva/cva.ts";

/** Card's look (`variant`) and spacing (`size`). `default` is raised off the page by an edge and the theme's raised
 * shadow; `flat` keeps the edge and drops the shadow, for a card inside a card or a panel, where a second shadow
 * reads as clutter; `inset` is a muted well with neither, such as a pivot's list of fields. A header band
 * (`CardHeader variant="band"`) takes the card's top padding into itself. */
const cardVariants = cva(
  "group/card relative flex flex-col overflow-hidden rounded-xl text-sm has-data-[slot=card-footer]:pb-0 has-[>[data-slot=card-header][data-variant=band]]:pt-0 has-[>img:first-child]:pt-0 *:[img:first-child]:rounded-t-xl *:[img:last-child]:rounded-b-xl",
  {
    variants: {
      variant: {
        default: "bg-card text-card-foreground shadow-sm ring-1 ring-border",
        flat: "bg-card text-card-foreground ring-1 ring-border",
        inset: "bg-muted text-foreground",
      },
      size: {
        default: "gap-4 py-5",
        sm: "gap-3 py-3",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

/** CardHeader's look. `band` sets the title on a muted strip across the card's top, ruled off from the body, for a
 * card that holds a chart or a grid; `rule` marks the header with a 2 px brand bar along its start edge. */
const cardHeaderVariants = cva(
  "group/card-header @container/card-header grid auto-rows-min grid-cols-1 items-start gap-1 rounded-t-xl px-5 group-data-[size=sm]/card:px-3",
  {
    variants: {
      variant: {
        default: "[.border-b]:pb-5 group-data-[size=sm]/card:[.border-b]:pb-3",
        band: "border-b border-border bg-muted py-3 group-data-[size=sm]/card:py-2",
        rule: "mx-5 rounded-none border-s-2 border-primary-rule px-0 ps-4 group-data-[size=sm]/card:mx-3",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);
/** A card: a raised panel on the `card` surface. `variant="flat"` drops its shadow, for a card inside a card or a
 * panel, and `variant="inset"` makes it a muted well; `size="sm"` tightens its spacing.
 *
 * @use For a panel that holds one subject on a page, such as a KPI or a form. Inside another card or a panel, use
 * `variant="flat"`; for a well that holds a list inside a panel, `variant="inset"`. For a row in a list, use Item; for
 * a message, Alert.
 * @see Item, Alert, Sparkline, Num, Button
 *
 * @example
 * ```tsx
 * import { Card, CardContent, CardDescription, CardHeader, CardTitle, Money } from "@basis/ui";
 *
 * <Card>
 *   <CardHeader>
 *     <CardTitle>Market value</CardTitle>
 *     <CardDescription>At yesterday's close</CardDescription>
 *   </CardHeader>
 *   <CardContent>
 *     <Money value={1_234_567.89} />
 *   </CardContent>
 * </Card>;
 * ```
 */
function Card({
  className,
  variant = "default",
  size = "default",
  ...props
}: ComponentProps<"div"> & VariantProps<typeof cardVariants>): ReactElement {
  return (
    <div
      data-slot="card"
      data-variant={variant}
      data-size={size}
      className={cn(cardVariants({ size, variant }), className)}
      {...props}
    />
  );
}

/** The card's title, description and action. With an action, the action takes a column of its own at the end.
 * `variant="band"` sets them on a muted strip across the card's top, ruled off from the body, for a card that holds
 * a chart or a grid. */
function CardHeader({
  className,
  variant = "default",
  ...props
}: ComponentProps<"div"> & VariantProps<typeof cardHeaderVariants>): ReactElement {
  return (
    <div
      data-slot="card-header"
      data-variant={variant}
      className={cn(cardHeaderVariants({ variant }), className)}
      {...props}
    />
  );
}

/** The card's title, in the body's size at the heading's weight, so weight rather than size sets it off. */
function CardTitle({ className, ...props }: ComponentProps<"div">): ReactElement {
  return (
    <div
      data-slot="card-title"
      className={cn("font-display text-sm leading-snug font-(--font-weight-heading)", className)}
      {...props}
    />
  );
}

/** A line under the card's title saying what the card shows. */
function CardDescription({ className, ...props }: ComponentProps<"div">): ReactElement {
  return (
    <div
      data-slot="card-description"
      className={cn("text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

/** A control at the header's end, such as a menu button, beside the title and description. */
function CardAction({ className, ...props }: ComponentProps<"div">): ReactElement {
  return (
    <div
      data-slot="card-action"
      className={cn("col-start-2 row-span-2 row-start-1 self-start justify-self-end", className)}
      {...props}
    />
  );
}

/** The card's body. */
function CardContent({ className, ...props }: ComponentProps<"div">): ReactElement {
  return (
    <div
      data-slot="card-content"
      className={cn("px-5 group-data-[size=sm]/card:px-3", className)}
      {...props}
    />
  );
}

/** The card's last row, for its actions or a note. */
function CardFooter({ className, ...props }: ComponentProps<"div">): ReactElement {
  return (
    <div
      data-slot="card-footer"
      className={cn(
        "flex items-center rounded-b-xl border-t bg-muted p-5 group-data-[size=sm]/card:p-3",
        className,
      )}
      {...props}
    />
  );
}

export { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle };
