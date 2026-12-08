/* Alert's classes, from shadcn's Base UI source (its base-nova style) with the theme's status variants added. They live
 * apart from alert.tsx because a component file exports only components; the package never exports them.
 *
 * shadcn lays an alert with an icon out as `grid-cols-[auto_1fr]`, an arbitrary value. Here the grid has no template:
 * the icon spans two rows in the first column and the title takes the second, so both columns are implicit `auto`
 * tracks, and `justify-start` keeps the icon's column at the icon's width while the text's column takes the rest. */

import { cva } from "#vendor/cva/cva.ts";

/** Alert's look. In the `tinted` appearance, the default, the status variants sit on their status's `-subtle` tint
 * with the status colour as text, a pair the theme holds to 5.5:1, and their description takes the status colour too,
 * since muted text on a tint does not. In the `quiet` one an alert sits on the card's surface with the page's border,
 * and only its icon, its title and a 2 px rule along its start take the status's colours, so several on a page read
 * as notices rather than slabs. Show the status with an icon as well as the colour. */
const alertVariants = cva(
  "group/alert relative grid w-full justify-start gap-1 rounded-lg border px-3 py-2 text-left text-sm has-data-[slot=alert-action]:relative has-data-[slot=alert-action]:pr-18 has-[>svg]:gap-x-2 *:[svg]:row-span-2 *:[svg]:translate-y-0.5 *:[svg]:text-current *:[svg:not([class*='size-'])]:size-(--control-md-icon)",
  {
    variants: {
      variant: {
        default: "bg-card text-card-foreground",
        success:
          "border-success-edge bg-success-subtle text-success *:data-[slot=alert-description]:text-success",
        warning:
          "border-warning-edge bg-warning-subtle text-warning *:data-[slot=alert-description]:text-warning",
        info: "border-info-edge bg-info-subtle text-info *:data-[slot=alert-description]:text-info",
        destructive:
          "border-destructive-edge bg-destructive-subtle text-destructive *:data-[slot=alert-description]:text-destructive",
      },
      appearance: {
        tinted: "",
        quiet:
          "rounded-none border-0 border-s-2 border-s-primary-rule bg-transparent py-1 ps-3 pe-0 text-foreground *:data-[slot=alert-description]:text-muted-foreground",
      },
    },
    compoundVariants: [
      {
        appearance: "quiet",
        variant: "success",
        class: "border-s-success *:[svg]:text-success *:data-[slot=alert-title]:text-success",
      },
      {
        appearance: "quiet",
        variant: "warning",
        class: "border-s-warning *:[svg]:text-warning *:data-[slot=alert-title]:text-warning",
      },
      {
        appearance: "quiet",
        variant: "info",
        class: "border-s-info *:[svg]:text-info *:data-[slot=alert-title]:text-info",
      },
      {
        appearance: "quiet",
        variant: "destructive",
        class:
          "border-s-destructive *:[svg]:text-destructive *:data-[slot=alert-title]:text-destructive",
      },
    ],
    defaultVariants: {
      variant: "default",
      appearance: "tinted",
    },
  },
);

export { alertVariants };
