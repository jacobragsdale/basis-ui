/* AppShell: the page every app's routes sit in, its root route's component. It holds the sidebar of the app's pages,
 * a header with the breadcrumbs, the environment banner, the command palette and the keyboard shortcuts with their `?`
 * list, so an app's pages hold only their own content, each in a Page. It keeps the browser's tab titled by the page
 * shown and the app (document-title.ts).
 *
 * It is one column the window's height: the banner, then the sidebar and the page, which scrolls inside it. The
 * sidebar's row contains its layout, so the sidebar's fixed panel is placed in the row, below the banner, rather than
 * in the window, where it would cover the banner's left edge. A Page takes the whole of the space below the header and
 * scrolls, or fills it, itself; any other content scrolls in the shell's padded column, as it did before Page. The page
 * shown sits in a ShortcutScope named by its title, so the shortcuts its components declare are its own: they win over
 * the app's, and go when it does.
 *
 * One TooltipProvider holds every tooltip in the shell to one delay, `tooltipDelay`: after one opens, its neighbours
 * open at once, as the sidebar's icon rail needs, and a pointer passing over a toolbar opens none.
 *
 * With `phoneTabs`, a phone is laid out as a phone's app (phone-nav.tsx): below `md` the document scrolls rather than
 * the shell's column, so the browser's bars shrink as the page scrolls and a tap on the status bar goes to the top; a
 * tab bar takes the sidebar's place and a back bar the header's, and the page keeps clear of both and of the notch.
 * The shell sets `--sticky-top`, how far below the window's top a sticky part of a page sits, under the back bar
 * while it shows, and `--gutter`, the side padding its column and a Page set their content in, which a picture that
 * runs edge to edge steps out of with `-mx-(--gutter)`. Without `phoneTabs` a phone gets the desktop's layout, the
 * sidebar a sheet behind the header's button. */

import { Outlet, useMatches } from "@tanstack/react-router";
import { cn } from "cn";
import { use, useMemo, useState } from "react";
import type { ReactElement, ReactNode } from "react";

import { AppSidebar } from "./app-sidebar.tsx";
import { CommandPalette } from "./command-palette.tsx";
import type { PaletteCommand } from "./command-palette.tsx";
import { useDocumentTitle } from "./document-title.ts";
import { EnvironmentBanner } from "./environment-banner.tsx";
import { PageCrumbContext } from "./page-crumb.ts";
import { PhoneBackBar, PhoneTabBar } from "./phone-nav.tsx";
import type { PhoneBarState } from "./phone-nav.tsx";
import type { PhoneTab } from "./phone-tabs.ts";
import type { PageCrumb } from "./page-crumb.ts";
import { RouteBreadcrumbs } from "./route-breadcrumbs.tsx";
import { ShortcutProvider, ShortcutScope } from "./shortcuts.tsx";
import { useIsMobile } from "./sidebar-context.ts";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "./sidebar.tsx";
import { TooltipProvider } from "./tooltip.tsx";

/** How long the pointer rests on a trigger before the first tooltip opens, in milliseconds. */
const tooltipDelay = 400;

interface AppShellProps {
  /** The app's name, at the top of the sidebar and in the browser's tab, after the page's title. */
  readonly appName: string;
  /** The app's mark before its name at the top of the sidebar, such as an icon; the name's first letter unless set. */
  readonly logo?: ReactNode;
  /** The environment the app runs in; none unless set. Production takes the labelled bar across the top, which
   * protects the user by its loudness; development and QA take a thin stripe in their colour, with a badge naming them
   * beside the app's name. */
  readonly environment?: "dev" | "qa" | "prod" | undefined;
  /** Commands the palette offers beside the app's pages, each with its label, keywords, group, icon and shortcut. */
  readonly commands?: readonly PaletteCommand[] | undefined;
  /** What the header holds at its end, after the breadcrumbs, such as the data's as-of date or a search. */
  readonly header?: ReactNode;
  /** What the sidebar's header holds under the app's name, such as a choice of desk. */
  readonly sidebarHeader?: ReactNode;
  /** The sidebar's footer, the user menu unless set: an app that sets it and keeps the user menu puts `<UserMenu />`
   * in it. */
  readonly sidebarFooter?: ReactNode;
  /** How the sidebar folds: `offcanvas` slides it away, `icon` folds it to a rail of its pages' icons. The user menu
   * needs the sidebar's width, so an app that folds to icons gives `sidebarFooter` SidebarMenuButtons of its own.
   * @default "offcanvas" */
  readonly collapsible?: "offcanvas" | "icon";
  /** What each page's sidebar item shows at its end, by the page's path, such as `{ "/inbox": 12 }`: a count of what
   * needs doing there, kept current by the app. */
  readonly badges?: Readonly<Record<string, ReactNode>> | undefined;
  /** What the sidebar holds below the pages, such as a list of saved views, each a SidebarMenuItem in a
   * SidebarGroup. */
  readonly sidebarSections?: ReactNode;
  /** The tabs of a phone's layout, three to five, each a page a visit starts from with its icon and one-word name:
   * below the `md` breakpoint they take the sidebar's place across the foot of the screen, a back bar takes the
   * header's on every other page, and the document scrolls, as a phone's app does. A phone gets the desktop's layout
   * unless set. The app's `index.html` gives its viewport `viewport-fit=cover`, so the bars keep clear of the notch
   * and the home indicator. */
  readonly phoneTabs?: readonly PhoneTab[] | undefined;
  /** The page; the matched route's, through `<Outlet />`, unless set. */
  readonly children?: ReactNode;
}

/** The page shown's shortcuts' scope: its Page's breadcrumb, else its route's title, else "This page". */
function PageShortcuts({
  crumb,
  children,
}: {
  readonly crumb: string | undefined;
  readonly children: ReactNode;
}): ReactElement {
  const title = useMatches({ select: (matches) => matches.at(-1)?.staticData.title });
  return <ShortcutScope name={crumb ?? title ?? "This page"}>{children}</ShortcutScope>;
}

/** The page beside the sidebar: the header with the sidebar's trigger, the breadcrumbs and the header's slot, and the
 * page, in its shortcuts' scope. */
function ShellPage({
  header,
  children,
  phone,
}: Pick<AppShellProps, "header" | "children"> & {
  /** The phone's back bar, which takes the header's place there, when the shell has phone tabs. */
  readonly phone: ReactNode;
}): ReactElement {
  const pageCrumb = use(PageCrumbContext);
  const phoned = phone !== null && phone !== undefined;
  return (
    <SidebarInset
      render={<div />}
      className={cn("min-h-0 min-w-0 overflow-hidden", phoned && "max-md:overflow-visible")}
    >
      {phone}
      <header
        className={cn(
          "flex h-12 shrink-0 items-center gap-2 border-b px-4",
          phoned && "max-md:hidden",
        )}
      >
        <SidebarTrigger />
        <RouteBreadcrumbs />
        {header === undefined ? null : (
          <div data-slot="app-shell-header" className="ml-auto flex min-w-0 items-center gap-2">
            {header}
          </div>
        )}
      </header>
      <main
        className={cn(
          "flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 *:shrink-0 has-data-[slot=page]:overflow-hidden has-data-[slot=page]:p-0",
          phoned && "max-md:overflow-visible max-md:has-data-[slot=page]:overflow-visible",
        )}
        // The side padding the column sets its content in, which a picture that runs edge to edge steps out of.
        style={{ "--gutter": "calc(var(--spacing) * 4)" }}
      >
        <PageShortcuts crumb={pageCrumb?.crumb}>{children ?? <Outlet />}</PageShortcuts>
      </main>
    </SidebarInset>
  );
}

/** The page's breadcrumb, which a Page sets and RouteBreadcrumbs shows. */
function usePageCrumbState(): PageCrumb {
  const [crumb, setCrumb] = useState<string | undefined>();
  return useMemo(() => ({ crumb, setCrumb }), [crumb]);
}

/** The environment across the top: production's labelled bar, or a stripe for the rest, which the sidebar's badge
 * names to the eye. The stripe stays the environment's name for assistive technology, since the sidebar's badge goes
 * with the sidebar in a narrow window. */
function EnvironmentTop({
  environment,
}: {
  readonly environment: NonNullable<AppShellProps["environment"]>;
}): ReactElement {
  return environment === "prod" ? (
    <EnvironmentBanner environment={environment} className="shrink-0" />
  ) : (
    <EnvironmentBanner environment={environment} variant="stripe" className="shrink-0" />
  );
}

/** How far below the window's top a sticky part of a page sits, `top-(--sticky-top)`: at the top on a wide screen, and
 * on a phone under the back bar while it shows, else under the status bar. */
function stickyTop(phone: boolean, bar: PhoneBarState): string {
  if (!phone) {
    return "0px";
  }
  return bar === "shown"
    ? "calc(var(--spacing) * 11 + 1px + env(safe-area-inset-top))"
    : "env(safe-area-inset-top)";
}

/** The shell's one column: the environment across the top, then the sidebar and the page. With phone tabs, a phone's
 * document scrolls, the tab bar sits across its foot, and the column keeps clear of the tab bar, of the notch and of
 * the back bar, for whatever sticks to a page's top. */
function ShellFrame({
  badges,
  children,
  environment,
  header,
  phoneTabs,
  sidebar,
}: Pick<AppShellProps, "badges" | "children" | "environment" | "header" | "phoneTabs"> & {
  readonly sidebar: ReactNode;
}): ReactElement {
  const [bar, setBar] = useState<PhoneBarState>("none");
  const narrow = useIsMobile();
  const phoned = phoneTabs !== undefined && phoneTabs.length > 0;
  return (
    <div
      data-slot="app-shell"
      data-phone={phoned ? "tabs" : undefined}
      data-phone-bar={phoned ? bar : undefined}
      className={cn(
        "flex h-svh flex-col",
        phoned &&
          "max-md:h-auto max-md:min-h-svh max-md:pb-tab-bar max-md:data-[phone-bar=none]:pt-safe",
      )}
      style={{ "--sticky-top": stickyTop(phoned && narrow, bar) }}
    >
      {environment === undefined ? null : <EnvironmentTop environment={environment} />}
      <SidebarProvider
        className={cn("min-h-0 flex-1 contain-layout", phoned && "max-md:contain-none")}
      >
        {sidebar}
        <ShellPage
          header={header}
          phone={phoned ? <PhoneBackBar onState={setBar} tabs={phoneTabs} /> : null}
        >
          {children}
        </ShellPage>
      </SidebarProvider>
      {phoned ? <PhoneTabBar badges={badges} tabs={phoneTabs} /> : null}
    </div>
  );
}

/** The layout of an app's pages: the sidebar built from the routes, in their groups, a header with the breadcrumbs,
 * the environment banner, Ctrl+K's command palette and `?`'s list of shortcuts. Make it the root route's component,
 * and put each route's content in a Page.
 *
 * @use For the layout of an app's pages: make it the root route's component, and give each page a Page. Put the app's
 * own parts in its slots, `header`, `sidebarHeader` and `sidebarFooter`. An app that needs another layout builds one
 * from the parts it holds, such as AppSidebar and RouteBreadcrumbs.
 * @see BasisApp, Page, AppSidebar, RouteBreadcrumbs, CommandPalette, EnvironmentBanner, UserMenu, useShortcut
 *
 * @example
 * ```tsx
 * import { AppShell, Badge, RefreshCwIcon } from "@basis/ui";
 * import { createRootRoute } from "@tanstack/react-router";
 *
 * const commands = [
 *   { icon: RefreshCwIcon, id: "refresh", label: "Refresh prices", run: () => undefined, shortcut: "mod+shift+r" },
 * ];
 *
 * export const rootRoute = createRootRoute({
 *   component: () => (
 *     <AppShell
 *       appName="Positions"
 *       environment="qa"
 *       commands={commands}
 *       header={<Badge variant="outline">Close of 6 Nov</Badge>}
 *     />
 *   ),
 * });
 * ```
 */
function AppShell({
  appName,
  logo,
  environment,
  commands,
  header,
  sidebarHeader,
  sidebarFooter,
  collapsible = "offcanvas",
  badges,
  sidebarSections,
  phoneTabs,
  children,
}: AppShellProps): ReactElement {
  const pageCrumb = usePageCrumbState();
  useDocumentTitle(appName);
  return (
    <TooltipProvider delay={tooltipDelay}>
      <ShortcutProvider>
        <PageCrumbContext value={pageCrumb}>
          <ShellFrame
            badges={badges}
            environment={environment}
            header={header}
            phoneTabs={phoneTabs}
            sidebar={
              <AppSidebar
                appName={appName}
                logo={logo}
                environment={environment === "prod" ? undefined : environment}
                header={sidebarHeader}
                footer={sidebarFooter}
                collapsible={collapsible}
                badges={badges}
                sections={sidebarSections}
              />
            }
          >
            {children}
          </ShellFrame>
          <CommandPalette commands={commands} />
        </PageCrumbContext>
      </ShortcutProvider>
    </TooltipProvider>
  );
}

export { AppShell };
export type { AppShellProps };
