/* Card's classes, from shadcn's Base UI source, with its look as variants: the raised card, a flat one for a card
 * inside a card or a panel, and an inset well. shadcn spaces a card through a `--card-spacing` property set by an
 * arbitrary class; here each part takes the spacing scale's step for the card's size, 5 by default and 3 when small,
 * so no class leaves the theme's scales. They live apart from card.tsx because a component file exports only
 * components; the package never exports them. */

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

export { cardHeaderVariants, cardVariants };
