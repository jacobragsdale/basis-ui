/* SidebarMenuButton's classes, from shadcn's Base UI source. The outline variant's arbitrary one-pixel shadows become
 * a ring in the sidebar's border colour, the focus ring is the theme's outline, in `sidebar-ring`, which that ring
 * cannot hide, and the small size keeps the 24 px target in the compact density. shadcn animates the button's width, height
 * and padding as the sidebar folds to its icon rail; here it folds at once, since animating size lays the page out
 * on every frame. They live apart from sidebar-menu.tsx because a component file exports only components; the
 * package never exports them. Items at rest are muted, where shadcn sets them in the sidebar's foreground, so the
 * current page's stands out and the sidebar recedes behind the page. */

import { cva } from "#vendor/cva/cva.ts";

/** SidebarMenuButton's look (`variant`) and height (`size`). On the icon rail every size is a square of `size-8`. An
 * item at rest is muted, hovered takes the sidebar's accent, and the current page's is on the accent in the
 * foreground colour at medium weight, so the three read apart by colour and weight. */
const sidebarMenuButtonVariants = cva(
  "peer/menu-button group/menu-button flex w-full items-center gap-2 overflow-hidden rounded-md p-2 text-left text-sm text-muted-foreground outline-hidden group-has-data-[sidebar=menu-action]/menu-item:pr-8 group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:p-2! hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-solid focus-visible:outline focus-visible:outline-offset-(--focus-offset) focus-visible:outline-sidebar-ring active:bg-sidebar-accent active:text-sidebar-accent-foreground disabled:pointer-events-none disabled:opacity-disabled aria-disabled:pointer-events-none aria-disabled:opacity-disabled data-active:bg-sidebar-accent data-active:font-medium data-active:text-foreground data-open:hover:bg-sidebar-accent data-open:hover:text-sidebar-accent-foreground [&_svg]:size-(--control-md-icon) [&_svg]:shrink-0 [&>span:last-child]:truncate",
  {
    variants: {
      variant: {
        default: "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
        outline:
          "bg-background ring-1 ring-sidebar-border hover:bg-sidebar-accent hover:text-sidebar-accent-foreground hover:ring-sidebar-accent",
      },
      size: {
        default: "h-8 text-sm",
        sm: "h-7 min-h-target min-w-target text-xs",
        lg: "h-12 text-sm group-data-[collapsible=icon]:p-0!",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export { sidebarMenuButtonVariants };
