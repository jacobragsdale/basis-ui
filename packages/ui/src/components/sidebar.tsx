/* Sidebar and its parts, from shadcn's Base UI source: the provider, the sidebar itself, its trigger, its rail and the
 * inset beside it; its header, footer and content; and its groups and menus. Its state, cookie and shortcut are in
 * sidebar-context.ts.
 *
 * Changes from shadcn's source:
 * - Only the fixed panel moves, folding to its icon rail or sliding off the canvas over 150 ms, while the gap that
 *   holds its place changes at once, so the page lays out once. shadcn animates the gap too, which lays the page out,
 *   and resizes its grids and charts, on every frame, and Citrix desktops draw on the CPU.
 * - The floating and inset rail's width is the rail plus the frame's padding through `box-content`, where shadcn
 *   adds them with arbitrary `calc()` widths.
 * - Below the `md` breakpoint it is a Sheet whose panel draws on Base UI's dialog with the Sheet's classes, from
 *   sheet-variants.ts, in the sidebar's colours: shadcn's colour classes on SheetContent would fail `no-restyle`.
 * - SidebarInset takes `render`, as its other parts do, so a page that has its own `<main>` can make it a `<div>`.
 * - The fixed panel's top and bottom size it, without shadcn's `h-svh`, so AppShell's row below its banner holds it.
 * - Slid off the canvas, the panel is `inert`, so Tab and a screen reader pass over what the eye cannot see; shadcn
 *   only moves it. Its rail goes with it, and the trigger and Ctrl+B bring it back. Folded to its icons, it stays.
 * - The content keeps its scrollbar, which shadcn hides with a utility from its own stylesheet.
 * - On the icon rail a group's label fades and moves away at once, where shadcn also animates its margin, and lets the
 *   pointer through: shadcn's, invisible, lies over the last item of the group above, which then takes no click.
 * - A menu button's tooltip opens only on the folded rail, through the Tooltip's `disabled`, where shadcn renders its
 *   popup and hides it.
 * - Right-to-left support is left out, as @basis/ui does throughout. */

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cn } from "cn";
import { PanelLeftIcon } from "lucide-react";
import type { ComponentProps, ReactElement, ReactNode } from "react";

import { cva } from "#vendor/cva/cva.ts";
import type { VariantProps } from "#vendor/cva/cva.ts";

import { Button } from "./button.tsx";
import { sheetContentVariants, sheetOverlayVariants } from "./sheet-variants.ts";
import { Sheet } from "./sheet.tsx";
import { SidebarContext, useSidebar, useSidebarState } from "./sidebar-context.ts";
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip.tsx";

const sidebarWidth = "16rem";
const sidebarWidthMobile = "18rem";
const sidebarWidthIcon = "3rem";

type SidebarSide = "left" | "right";
type SidebarVariant = "sidebar" | "floating" | "inset";
type SidebarCollapsible = "offcanvas" | "icon" | "none";

interface SidebarProviderProps extends ComponentProps<"div"> {
  /** Whether the sidebar starts open when the cookie holds no choice yet; `true` by default. */
  readonly defaultOpen?: boolean | undefined;
  /** Whether the sidebar is open, when the app controls it. */
  readonly open?: boolean | undefined;
  /** Called with whether the sidebar is open each time the user opens or closes it, controlled or not. */
  readonly onOpenChange?: ((open: boolean) => void) | undefined;
}

/** Holds the sidebar's state for the Sidebar, its trigger and `useSidebar`, and lays the sidebar and the page's
 * SidebarInset out side by side. Ctrl+B or Cmd+B toggles the sidebar, and the `basis-ui-sidebar` cookie keeps the
 * choice for a week. */
function SidebarProvider({
  defaultOpen = true,
  open,
  onOpenChange,
  className,
  style,
  children,
  ...props
}: SidebarProviderProps): ReactElement {
  const context = useSidebarState({ defaultOpen, onOpenChange, open });
  return (
    <SidebarContext value={context}>
      <div
        data-slot="sidebar-wrapper"
        style={{
          "--sidebar-width": sidebarWidth,
          "--sidebar-width-icon": sidebarWidthIcon,
          ...style,
        }}
        className={cn(
          "group/sidebar-wrapper flex min-h-svh w-full has-data-[variant=inset]:bg-sidebar",
          className,
        )}
        {...props}
      >
        {children}
      </div>
    </SidebarContext>
  );
}

interface SidebarProps extends ComponentProps<"div"> {
  /** The edge of the page the sidebar sits against: the left by default. */
  readonly side?: SidebarSide | undefined;
  /** `sidebar` sits against the page's edge, `floating` is a raised panel, `inset` sets the page in a panel. */
  readonly variant?: SidebarVariant | undefined;
  /** `offcanvas` slides it away, `icon` folds it to its icons, `none` keeps it open. */
  readonly collapsible?: SidebarCollapsible | undefined;
}

/** The sidebar below the `md` breakpoint: a Sheet, opened by the trigger, whose panel draws on Base UI's dialog with
 * the Sheet's classes in the sidebar's colours and width, and without the Sheet's close button. */
function SidebarSheet({
  side,
  children,
}: {
  readonly side: SidebarSide;
  readonly children: ReactNode;
}): ReactElement {
  const { openMobile, setOpenMobile } = useSidebar();
  return (
    <Sheet open={openMobile} onOpenChange={setOpenMobile}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop data-slot="sheet-overlay" className={sheetOverlayVariants()} />
        <DialogPrimitive.Popup
          data-sidebar="sidebar"
          data-slot="sidebar"
          data-mobile="true"
          data-side={side}
          style={{ "--sidebar-width": sidebarWidthMobile }}
          className={cn(
            sheetContentVariants(),
            "gap-0 bg-sidebar text-sidebar-foreground data-[side=left]:w-(--sidebar-width) data-[side=right]:w-(--sidebar-width)",
          )}
        >
          <DialogPrimitive.Title className="sr-only">Sidebar</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            Displays the mobile sidebar.
          </DialogPrimitive.Description>
          <div className="flex h-full w-full flex-col">{children}</div>
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </Sheet>
  );
}

/** The sidebar from the `md` breakpoint up: a gap that holds its place in the row, and the fixed panel over it. */
function SidebarDesktop({
  side = "left",
  variant = "sidebar",
  collapsible = "offcanvas",
  className,
  children,
  ...props
}: SidebarProps): ReactElement {
  const { state } = useSidebar();
  const framed = variant === "floating" || variant === "inset";
  return (
    <div
      className="group peer hidden text-sidebar-foreground md:block"
      data-state={state}
      data-collapsible={state === "collapsed" ? collapsible : ""}
      data-variant={variant}
      data-side={side}
      data-slot="sidebar"
    >
      <div
        data-slot="sidebar-gap"
        className={cn(
          "relative w-(--sidebar-width) bg-transparent group-data-[collapsible=offcanvas]:w-0 group-data-[side=right]:rotate-180 group-data-[collapsible=icon]:w-(--sidebar-width-icon)",
          framed && "group-data-[collapsible=icon]:box-content group-data-[collapsible=icon]:px-2",
        )}
      />
      <div
        data-slot="sidebar-container"
        data-side={side}
        inert={state === "collapsed" && collapsible === "offcanvas"}
        className={cn(
          "fixed inset-y-0 z-raised hidden w-(--sidebar-width) transition-sidebar duration-panel ease-out group-data-[collapsible=icon]:w-(--sidebar-width-icon) data-[side=left]:left-0 data-[side=left]:group-data-[collapsible=offcanvas]:-translate-x-full data-[side=right]:right-0 data-[side=right]:group-data-[collapsible=offcanvas]:translate-x-full md:flex",
          framed
            ? "p-2 group-data-[collapsible=icon]:box-content group-data-[collapsible=icon]:h-auto"
            : "group-data-[side=left]:border-r group-data-[side=right]:border-l",
          className,
        )}
        {...props}
      >
        <div
          data-sidebar="sidebar"
          data-slot="sidebar-inner"
          className="flex size-full flex-col bg-sidebar group-data-[variant=floating]:rounded-lg group-data-[variant=floating]:shadow-sm group-data-[variant=floating]:ring-1 group-data-[variant=floating]:ring-sidebar-border"
        >
          {children}
        </div>
      </div>
    </div>
  );
}

/** The app's sidebar, for its navigation. It folds by `collapsible`, and is a sheet below the `md` breakpoint. */
function Sidebar({
  side = "left",
  variant = "sidebar",
  collapsible = "offcanvas",
  className,
  children,
  ...props
}: SidebarProps): ReactElement {
  const { isMobile } = useSidebar();
  if (collapsible === "none") {
    return (
      <div
        data-slot="sidebar"
        className={cn(
          "flex h-full w-(--sidebar-width) flex-col bg-sidebar text-sidebar-foreground",
          className,
        )}
        {...props}
      >
        {children}
      </div>
    );
  }
  if (isMobile) {
    return <SidebarSheet side={side}>{children}</SidebarSheet>;
  }
  return (
    <SidebarDesktop
      side={side}
      variant={variant}
      collapsible={collapsible}
      className={className}
      {...props}
    >
      {children}
    </SidebarDesktop>
  );
}

/** The button that opens and closes the sidebar, named "Toggle Sidebar", whose tooltip gives its shortcut. */
function SidebarTrigger({ onClick, ...props }: ComponentProps<typeof Button>): ReactElement {
  const { toggleSidebar } = useSidebar();
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            data-sidebar="trigger"
            data-slot="sidebar-trigger"
            variant="ghost"
            size="icon-sm"
            onClick={(event) => {
              onClick?.(event);
              toggleSidebar();
            }}
            {...props}
          />
        }
      >
        <PanelLeftIcon />
        <span className="sr-only">Toggle Sidebar</span>
      </TooltipTrigger>
      <TooltipContent side="bottom" shortcut="mod+b">
        Toggle sidebar
      </TooltipContent>
    </Tooltip>
  );
}

/** A thin strip along the sidebar's edge that toggles it when clicked, for the pointer. It is out of the tab order,
 * and narrower than the 24 px target, as shadcn draws it: SidebarTrigger and the shortcut do the same, which is
 * WCAG 2.2's exception for a target with an equivalent. */
function SidebarRail({ className, ...props }: ComponentProps<"button">): ReactElement {
  const { toggleSidebar } = useSidebar();
  return (
    <button
      type="button"
      data-sidebar="rail"
      data-slot="sidebar-rail"
      aria-label="Toggle Sidebar"
      tabIndex={-1}
      onClick={toggleSidebar}
      title="Toggle Sidebar"
      className={cn(
        "absolute inset-y-0 z-raised hidden w-4 -translate-x-1/2 transition-sidebar ease-linear group-data-[side=left]:-right-4 group-data-[side=right]:left-0 after:absolute after:inset-y-0 after:start-1/2 after:w-0.5 hover:after:bg-sidebar-border sm:flex",
        "in-data-[side=left]:cursor-w-resize in-data-[side=right]:cursor-e-resize",
        "[[data-side=left][data-state=collapsed]_&]:cursor-e-resize [[data-side=right][data-state=collapsed]_&]:cursor-w-resize",
        "group-data-[collapsible=offcanvas]:translate-x-0 group-data-[collapsible=offcanvas]:after:left-full hover:group-data-[collapsible=offcanvas]:bg-sidebar",
        "[[data-side=left][data-collapsible=offcanvas]_&]:-right-2 [[data-side=right][data-collapsible=offcanvas]_&]:-left-2",
        className,
      )}
      {...props}
    />
  );
}

/** The page beside the sidebar, its `<main>` or the element `render` names; with the inset variant, a raised panel. */
function SidebarInset({
  className,
  render,
  ...props
}: useRender.ComponentProps<"main">): ReactElement {
  const classes = cn(
    "relative flex w-full flex-1 flex-col bg-background md:peer-data-[variant=inset]:m-2 md:peer-data-[variant=inset]:ml-0 md:peer-data-[variant=inset]:rounded-xl md:peer-data-[variant=inset]:shadow-sm md:peer-data-[variant=inset]:peer-data-[state=collapsed]:ml-2",
    className,
  );
  return useRender({
    defaultTagName: "main",
    props: mergeProps<"main">({ className: classes }, props),
    render,
    state: { slot: "sidebar-inset" },
  });
}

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

/** A group of the sidebar's content, with an optional `SidebarGroupLabel`. */
function SidebarGroup({ className, ...props }: ComponentProps<"div">): ReactElement {
  return (
    <div
      data-slot="sidebar-group"
      data-sidebar="group"
      className={cn("relative flex w-full min-w-0 flex-col p-2", className)}
      {...props}
    />
  );
}

/** The group's heading, hidden on the icon rail. */
function SidebarGroupLabel({
  className,
  render,
  ...props
}: useRender.ComponentProps<"div">): ReactElement {
  const classes = cn(
    "flex h-8 shrink-0 items-center rounded-md px-2 text-xs font-medium text-muted-foreground focus-visible:outline-sidebar-ring outline-hidden transition-opacity group-data-[collapsible=icon]:pointer-events-none group-data-[collapsible=icon]:-mt-8 group-data-[collapsible=icon]:opacity-0 focus-visible:outline-solid focus-visible:outline focus-visible:outline-offset-(--focus-offset) [&>svg]:size-(--control-md-icon) [&>svg]:shrink-0",
    className,
  );
  return useRender({
    defaultTagName: "div",
    props: mergeProps<"div">({ className: classes }, props),
    render,
    state: { sidebar: "group-label", slot: "sidebar-group-label" },
  });
}

/** The body of a sidebar group, under its label. */
function SidebarGroupContent({ className, ...props }: ComponentProps<"div">): ReactElement {
  return (
    <div
      data-slot="sidebar-group-content"
      data-sidebar="group-content"
      className={cn("w-full text-sm", className)}
      {...props}
    />
  );
}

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

/** SidebarMenuButton's look (`variant`) and height (`size`). On the icon rail every size is a square of `size-8`. An
 * item at rest is muted, hovered takes the sidebar's accent, and the current page's is on the accent in the
 * foreground colour at medium weight, so the three read apart by colour and weight. */
const sidebarMenuButtonVariants = cva(
  "peer/menu-button group/menu-button flex w-full items-center gap-2 overflow-hidden rounded-md p-2 text-left text-sm text-muted-foreground outline-hidden group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:p-2! hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-solid focus-visible:outline focus-visible:outline-offset-(--focus-offset) focus-visible:outline-sidebar-ring active:bg-sidebar-accent active:text-sidebar-accent-foreground disabled:pointer-events-none disabled:opacity-disabled aria-disabled:pointer-events-none aria-disabled:opacity-disabled data-active:bg-sidebar-accent data-active:font-medium data-active:text-foreground data-open:hover:bg-sidebar-accent data-open:hover:text-sidebar-accent-foreground [&_svg]:size-(--control-md-icon) [&_svg]:shrink-0 [&>span:last-child]:truncate",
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

export {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger,
};
export type { SidebarMenuButtonProps, SidebarProps, SidebarProviderProps };
