/* Sidebar's sections, from shadcn's Base UI source: its header, footer and the content between them. The content keeps
 * its scrollbar, which shadcn hides with a utility from its own stylesheet. */

import { cn } from "cn";
import type { ComponentProps, ReactElement } from "react";

/** The sidebar's top row, over its content, for the app's name. */
function SidebarHeader({ className, ...props }: ComponentProps<"div">): ReactElement {
  return (
    <div
      data-slot="sidebar-header"
      data-sidebar="header"
      className={cn("flex flex-col gap-2 p-2", className)}
      {...props}
    />
  );
}

/** The sidebar's bottom row, under its content, for the user menu or settings. */
function SidebarFooter({ className, ...props }: ComponentProps<"div">): ReactElement {
  return (
    <div
      data-slot="sidebar-footer"
      data-sidebar="footer"
      className={cn("flex flex-col gap-2 p-2", className)}
      {...props}
    />
  );
}

/** The sidebar's scrolling middle, between its header and footer. */
function SidebarContent({ className, ...props }: ComponentProps<"div">): ReactElement {
  return (
    <div
      data-slot="sidebar-content"
      data-sidebar="content"
      className={cn(
        "flex min-h-0 flex-1 flex-col gap-0 overflow-auto group-data-[collapsible=icon]:overflow-hidden",
        className,
      )}
      {...props}
    />
  );
}

export { SidebarContent, SidebarFooter, SidebarHeader };
