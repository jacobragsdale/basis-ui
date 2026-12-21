/* Sidebar's menus, from shadcn's Base UI source: the list of menu items, each a SidebarMenuButton
 * (sidebar-menu-button.tsx) with an optional badge. */

import { cn } from "cn";
import type { ComponentProps, ReactElement } from "react";

/** A list of the sidebar's menu items.
 *
 * @use For a sidebar of links built by hand. In an app on AppShell, AppSidebar builds it from the routes.
 * @see AppSidebar, AppShell
 *
 * @example
 * ```tsx
 * import {
 *   Sidebar,
 *   SidebarContent,
 *   SidebarGroup,
 *   SidebarGroupContent,
 *   SidebarGroupLabel,
 *   SidebarInset,
 *   SidebarMenu,
 *   SidebarMenuButton,
 *   SidebarMenuItem,
 *   SidebarProvider,
 *   SidebarTrigger,
 * } from "@basis/ui";
 *
 * <SidebarProvider>
 *   <Sidebar>
 *     <SidebarContent>
 *       <SidebarGroup>
 *         <SidebarGroupLabel>Books</SidebarGroupLabel>
 *         <SidebarGroupContent>
 *           <SidebarMenu>
 *             <SidebarMenuItem>
 *               <SidebarMenuButton isActive render={<a href="/positions" />}>
 *                 Positions
 *               </SidebarMenuButton>
 *             </SidebarMenuItem>
 *           </SidebarMenu>
 *         </SidebarGroupContent>
 *       </SidebarGroup>
 *     </SidebarContent>
 *   </Sidebar>
 *   <SidebarInset>
 *     <SidebarTrigger />
 *   </SidebarInset>
 * </SidebarProvider>;
 * ```
 */
function SidebarMenu({ className, ...props }: ComponentProps<"ul">): ReactElement {
  return (
    <ul
      data-slot="sidebar-menu"
      data-sidebar="menu"
      className={cn("flex w-full min-w-0 flex-col gap-0", className)}
      {...props}
    />
  );
}

/** One item of a sidebar menu, holding a `SidebarMenuButton`. */
function SidebarMenuItem({ className, ...props }: ComponentProps<"li">): ReactElement {
  return (
    <li
      data-slot="sidebar-menu-item"
      data-sidebar="menu-item"
      className={cn("relative", className)}
      {...props}
    />
  );
}

/** A count or short label at the end of a menu item. */
function SidebarMenuBadge({ className, ...props }: ComponentProps<"div">): ReactElement {
  return (
    <div
      data-slot="sidebar-menu-badge"
      data-sidebar="menu-badge"
      className={cn(
        "pointer-events-none absolute right-1 flex h-5 min-w-5 items-center justify-center rounded-md px-1 text-xs font-medium text-sidebar-foreground tabular-nums select-none group-data-[collapsible=icon]:hidden peer-hover/menu-button:text-sidebar-accent-foreground peer-data-active/menu-button:text-sidebar-accent-foreground peer-data-[size=default]/menu-button:top-1.5 peer-data-[size=lg]/menu-button:top-2.5 peer-data-[size=sm]/menu-button:top-1",
        className,
      )}
      {...props}
    />
  );
}

export { SidebarMenu, SidebarMenuBadge, SidebarMenuItem };
