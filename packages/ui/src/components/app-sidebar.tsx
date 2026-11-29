/* The app's sidebar, built from its route tree: one item for each titled page, under its group's heading, the current
 * one marked, and the user menu in its footer. A page added to the routes appears here with no change to the sidebar.
 * A page that has no item, such as a bond's at `/bonds/$security`, marks the item it lies under, `/bonds`. Each item
 * names itself in a tooltip on the folded icon rail. The header holds the app's mark, its name, and a badge of the
 * environment when AppShell draws the environment as a stripe; the mark stays on the folded rail. */

import { Link, useRouterState } from "@tanstack/react-router";
import type { ReactElement, ReactNode } from "react";

import { EnvironmentBanner } from "./environment-banner.tsx";
import { currentEntry, groupEntries, useRouteEntries } from "./route-entries.ts";
import { useSidebar } from "./sidebar-context.ts";
import type { RouteEntry } from "./route-entries.ts";
import { Sidebar, SidebarRail } from "./sidebar.tsx";
import { SidebarGroup, SidebarGroupContent, SidebarGroupLabel } from "./sidebar-group.tsx";
import { SidebarMenu, SidebarMenuBadge, SidebarMenuItem } from "./sidebar-menu.tsx";
import { SidebarMenuButton } from "./sidebar-menu-button.tsx";
import { SidebarContent, SidebarFooter, SidebarHeader } from "./sidebar-sections.tsx";
import { UserMenu } from "./user-menu.tsx";

/** A link's active state is the sidebar's to say, by `currentEntry`, not the router's, which would mark `/` on every
 * page. */
const exactly = { exact: true, includeSearch: false } as const;

/** One group's pages, under its heading if it has one. */
function PageGroup({
  label,
  entries,
  current,
  badges,
}: {
  readonly label: string | undefined;
  readonly entries: readonly RouteEntry[];
  readonly current: RouteEntry | undefined;
  readonly badges: Readonly<Record<string, ReactNode>> | undefined;
}): ReactElement {
  // In a narrow window the sidebar is a sheet over the page, which a page chosen from it closes, to show the page.
  const { setOpenMobile } = useSidebar();
  return (
    <SidebarGroup>
      {label === undefined ? null : <SidebarGroupLabel>{label}</SidebarGroupLabel>}
      <SidebarGroupContent>
        <SidebarMenu>
          {entries.map(({ id, title, to, icon: Icon }) => (
            <SidebarMenuItem key={id}>
              <SidebarMenuButton
                isActive={id === current?.id}
                tooltip={title}
                render={
                  <Link
                    to={to}
                    activeOptions={exactly}
                    aria-current={id === current?.id ? "page" : undefined}
                    onClick={() => {
                      setOpenMobile(false);
                    }}
                  />
                }
              >
                {Icon === undefined ? null : <Icon />}
                <span>{title}</span>
              </SidebarMenuButton>
              {badges?.[to] === undefined ? null : (
                <SidebarMenuBadge>{badges[to]}</SidebarMenuBadge>
              )}
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarGroupContent>
    </SidebarGroup>
  );
}

interface AppSidebarProps {
  /** The app's name, at the top of the sidebar. */
  readonly appName: string;
  /** The app's mark before its name, such as an icon, on a small tile in the brand's colour; the name's first letter
   * unless set. */
  readonly logo?: ReactNode;
  /** The environment the app runs in, named to the eye by a badge beside the app's name, for a layout whose stripe
   * names it to assistive technology; none unless set. AppShell sets it for development and QA, which it marks with
   * a stripe rather than a labelled bar. */
  readonly environment?: "dev" | "qa" | "prod" | undefined;
  /** What the sidebar's header holds under the app's name, such as a choice of desk. */
  readonly header?: ReactNode;
  /** The sidebar's footer, the user menu unless set: an app that sets it and keeps the user menu puts `<UserMenu />`
   * in it. */
  readonly footer?: ReactNode;
  /** How the sidebar folds, by its trigger, its rail or Ctrl+B: `offcanvas` slides it away, `icon` folds it to a rail
   * of its pages' icons, each named by a tooltip. The user menu needs the sidebar's width, so a sidebar that folds to
   * icons takes a `footer` of SidebarMenuButtons.
   * @default "offcanvas" */
  readonly collapsible?: "offcanvas" | "icon";
  /** What each page's item shows at its end, by the page's path, such as a count of what needs doing there. */
  readonly badges?: Readonly<Record<string, ReactNode>> | undefined;
  /** What the sidebar holds below the pages, such as a list of saved views. */
  readonly sections?: ReactNode;
}

/** The app's mark and name, and the environment's badge, in the sidebar's top row. */
function Brand({
  appName,
  logo,
  environment,
}: Pick<AppSidebarProps, "appName" | "logo" | "environment">): ReactElement {
  return (
    <div
      data-slot="app-sidebar-brand"
      className="flex h-(--control-lg-height) min-w-0 items-center gap-2 px-2 group-data-[collapsible=icon]:px-0"
    >
      <span
        aria-hidden="true"
        data-slot="app-sidebar-mark"
        className="flex size-(--control-sm-height) shrink-0 items-center justify-center rounded-md bg-primary text-xs font-semibold text-primary-foreground [&_svg]:size-(--control-md-icon)"
      >
        {logo ?? appName.slice(0, 1).toUpperCase()}
      </span>
      <span className="min-w-0 flex-1 truncate text-sm font-semibold group-data-[collapsible=icon]:hidden">
        {appName}
      </span>
      {environment === undefined ? null : (
        <EnvironmentBanner
          environment={environment}
          variant="badge"
          // AppShell's stripe names the environment for assistive technology; the badge repeats it for the eye.
          aria-hidden="true"
          className="group-data-[collapsible=icon]:hidden"
        />
      )}
    </div>
  );
}

/** The sidebar of an app's pages, from the titles and groups its routes set in `staticData`. `AppShell` holds one.
 *
 * @use AppShell holds one; use it alone only in a layout of the app's own. For a sidebar of links built by hand, use
 * SidebarMenu.
 * @see AppShell, SidebarProvider, SidebarInset, SidebarMenu, UserMenu, useRouteEntries
 *
 * @example
 * ```tsx
 * import { AppSidebar, SidebarInset, SidebarProvider } from "@basis/ui";
 *
 * <SidebarProvider>
 *   <AppSidebar appName="Positions" />
 *   <SidebarInset>Page</SidebarInset>
 * </SidebarProvider>;
 * ```
 */
function AppSidebar({
  appName,
  logo,
  environment,
  header,
  footer,
  collapsible = "offcanvas",
  badges,
  sections,
}: AppSidebarProps): ReactElement {
  const entries = useRouteEntries();
  const path = useRouterState({ select: (state) => state.location.pathname });
  const current = currentEntry(entries, path);
  return (
    // The sidebar is the app's complementary landmark, named by the app, so its header and footer sit in one.
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- Sidebar renders shadcn's fixed container, a div; an aside round it would sit outside the fixed panel.
    <Sidebar collapsible={collapsible} role="complementary" aria-label={appName}>
      <SidebarHeader>
        <Brand appName={appName} logo={logo} environment={environment} />
        {header}
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label="Pages">
          {groupEntries(entries).map(([label, grouped]) => (
            <PageGroup
              key={label ?? ""}
              label={label}
              entries={grouped}
              current={current}
              badges={badges}
            />
          ))}
        </nav>
        {sections}
      </SidebarContent>
      <SidebarFooter>{footer ?? <UserMenu />}</SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

export { AppSidebar };
export type { AppSidebarProps };
