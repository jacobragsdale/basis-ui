/* PictureCard's classes. They live apart from picture-card.tsx because a component file exports only components; the
 * package never exports them. */

import { cva } from "#vendor/cva/cva.ts";

/** PictureCard's look: its caption under the picture, on the card's surface, or over the picture's foot, on the veil's
 * colour, for a card that is all picture. */
const pictureCardVariants = cva(
  "group/picture-card relative flex w-full min-w-0 flex-col overflow-hidden rounded-lg text-card-foreground outline-none transition-shadow focus-visible:outline-solid focus-visible:outline focus-visible:outline-offset-(--focus-offset) focus-visible:outline-ring",
  {
    variants: {
      caption: {
        under: "bg-card ring-1 ring-edge hover:ring-ring",
        over: "bg-card",
      },
    },
    defaultVariants: {
      caption: "under",
    },
  },
);

export { pictureCardVariants };
