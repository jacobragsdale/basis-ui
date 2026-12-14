/* SidebarMenuButton, from shadcn's Base UI source: a menu's button or, through `render`, its link, with an optional
 * Tooltip that names it while the sidebar is folded to its icon rail. The tooltip opens only on the folded rail,
 * through the Tooltip's `disabled`, where shadcn renders its popup and hides it. */

import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cn } from "cn";
import type { ComponentProps, ReactElement } from "react";

import type { VariantProps } from "#vendor/cva/cva.ts";

import { useSidebar } from "./sidebar-context.ts";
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
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip.tsx";

type SidebarMenuButtonProps = useRender.ComponentProps<"button"> &
  VariantProps<typeof sidebarMenuButtonVariants> & {
    /** Marks the button as the current page's, with `data-active`. */
    readonly isActive?: boolean | undefined;
    /** What names the button on the folded rail: its text, or TooltipContent's props. */
    readonly tooltip?: string | ComponentProps<typeof TooltipContent> | undefined;
  };

/** A menu's button, or its link through `render`, as in `<SidebarMenuButton render={<Link to="/trades" />}>`. */
function SidebarMenuButton({
  render,
  isActive = false,
  variant = "default",
  size = "default",
  tooltip,
  className,
  ...props
}: SidebarMenuButtonProps): ReactElement {
  const { isMobile, state } = useSidebar();
  const classes = cn(sidebarMenuButtonVariants({ size, variant }), className);
  const button = useRender({
    defaultTagName: "button",
    props: mergeProps<"button">({ className: classes }, props),
    render: tooltip === undefined ? render : <TooltipTrigger render={render} />,
    state: { active: isActive, sidebar: "menu-button", size, slot: "sidebar-menu-button" },
  });
  if (tooltip === undefined) {
    return button;
  }
  const content = typeof tooltip === "string" ? { children: tooltip } : tooltip;
  return (
    <Tooltip disabled={state !== "collapsed" || isMobile}>
      {button}
      <TooltipContent side="right" align="center" {...content} />
    </Tooltip>
  );
}

export { SidebarMenuButton };
