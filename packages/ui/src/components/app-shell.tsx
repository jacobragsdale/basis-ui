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
 * For the keyboard and a screen reader, "Skip to content" is the first stop for Tab, shown only while it has the focus,
 * and moves the focus to the main region. A change of page moves the focus to the new page's heading and speaks its
 * title once in a polite live region (route-focus.ts).
 *
 * One TooltipProvider holds every tooltip in the shell to one delay, `tooltipDelay`: after one opens, its neighbours
 * open at once, as the sidebar's icon rail needs, and a pointer passing over a toolbar opens none. */

import { Outlet, useMatches } from "@tanstack/react-router";
import { use, useId, useMemo, useRef, useState } from "react";
import type { ReactElement, ReactNode, RefObject } from "react";

import { AppSidebar } from "./app-sidebar.tsx";
import { CommandPalette } from "./command-palette.tsx";
import { PageCommandsContext, usePageCommandList } from "./command-palette-context.ts";
import type { PaletteCommand } from "./command-palette-context.ts";
import { useDocumentTitle } from "./document-title.ts";
import { EnvironmentBanner } from "./environment-banner.tsx";
import { PageCrumbContext } from "./page-crumb.ts";
import { RouteBreadcrumbs } from "./route-breadcrumbs.tsx";
import { useRouteFocus } from "./route-focus.ts";
import { ShortcutProvider, ShortcutScope } from "./shortcuts.tsx";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "./sidebar.tsx";
import { useSidebar } from "./sidebar-context.ts";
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
  /** Optional async entity search (e.g. CUSIPs, accounts, counterparties) surfaced in the command palette. */
  readonly searchEntities?:
    | ((query: string, signal: AbortSignal) => Promise<readonly PaletteCommand[]>)
    | undefined;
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

/** "Skip to content", the shell's first stop for Tab: hidden until it has the focus, it moves the focus to the main
 * region, past the sidebar and the header. */
function SkipLink({
  mainId,
  main,
}: {
  readonly mainId: string;
  readonly main: RefObject<HTMLElement | null>;
}): ReactElement {
  return (
    <a
      href={`#${mainId}`}
      data-slot="app-shell-skip-link"
      className="fixed top-2 left-2 z-notice rounded-md bg-background px-4 py-2 text-sm font-medium text-foreground shadow-md ring-1 ring-edge outline-none not-focus:sr-only focus-visible:outline-solid focus-visible:outline focus-visible:outline-offset-(--focus-offset) focus-visible:outline-ring"
      onClick={(event) => {
        // The router keeps the address; the link only moves the focus.
        event.preventDefault();
        main.current?.focus();
      }}
    >
      Skip to content
    </a>
  );
}

/** The page beside the sidebar: the header with the sidebar's trigger, the breadcrumbs and the header's slot, and the
 * page, in its shortcuts' scope, in the main region that the skip link and a change of page move the focus to. */
function ShellPage({
  environment,
  header,
  children,
  mainId,
  main,
}: Pick<AppShellProps, "environment" | "header" | "children"> & {
  readonly mainId: string;
  readonly main: RefObject<HTMLElement | null>;
}): ReactElement {
  const pageCrumb = use(PageCrumbContext);
  const { isMobile, open } = useSidebar();
  const live = useRef<HTMLOutputElement>(null);
  useRouteFocus(main, live);
  const showHeaderEnv = (environment === "dev" || environment === "qa") && (!open || isMobile);
  return (
    <SidebarInset render={<div />} className="min-h-0 min-w-0 overflow-hidden">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b px-4">
        <SidebarTrigger />
        {showHeaderEnv ? (
          <EnvironmentBanner environment={environment} variant="badge" aria-hidden="true" />
        ) : null}
        <RouteBreadcrumbs />
        {header === undefined ? null : (
          <div data-slot="app-shell-header" className="ml-auto flex min-w-0 items-center gap-2">
            {header}
          </div>
        )}
      </header>
      <main
        ref={main}
        id={mainId}
        tabIndex={-1}
        className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 outline-none *:shrink-0 focus-visible:outline-solid focus-visible:outline focus-visible:-outline-offset-(--focus-width) focus-visible:outline-ring has-data-[slot=page]:overflow-hidden has-data-[slot=page]:p-0"
      >
        {/* Where a change of page speaks the new page's title, once. */}
        <output ref={live} data-slot="app-shell-announcer" className="sr-only" />
        <PageShortcuts crumb={pageCrumb?.crumb}>{children ?? <Outlet />}</PageShortcuts>
      </main>
    </SidebarInset>
  );
}

/** Holds the page's breadcrumb, which a Page sets and RouteBreadcrumbs shows, so a page that sets it renders the
 * breadcrumbs and the page's scope again, and not the shell round them: the sidebar and the command palette. */
function PageCrumbProvider({ children }: { readonly children: ReactNode }): ReactElement {
  const [crumb, setCrumb] = useState<string | undefined>();
  const pageCrumb = useMemo(() => ({ crumb, setCrumb }), [crumb]);
  return <PageCrumbContext value={pageCrumb}>{children}</PageCrumbContext>;
}

/** Keeps the tab's title to the page shown, from a leaf of its own, so a change of title renders nothing else. */
function DocumentTitle({
  appName,
  environment,
}: Pick<AppShellProps, "appName" | "environment">): null {
  const pageCrumb = use(PageCrumbContext);
  useDocumentTitle(appName, pageCrumb?.crumb, environment);
  return null;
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

/** The layout of an app's pages: the sidebar built from the routes, in their groups, a header with the breadcrumbs,
 * the environment banner, Ctrl+K's command palette and `?`'s list of shortcuts. Make it the root route's component,
 * and put each route's content in a Page. Its first stop for Tab is "Skip to content", and a change of page moves the
 * focus to the new page's heading, its Page's title, and speaks the title.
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
function AppShell(props: AppShellProps): ReactElement {
  const { appName, logo, environment, commands, searchEntities, header, children } = props;
  const pageCommands = usePageCommandList();
  const mainId = useId();
  const main = useRef<HTMLElement>(null);
  const allCommands =
    commands === undefined ? pageCommands.commands : [...commands, ...pageCommands.commands];
  return (
    <TooltipProvider delay={tooltipDelay}>
      <ShortcutProvider>
        <PageCommandsContext value={pageCommands.registry}>
          <PageCrumbProvider>
            <DocumentTitle appName={appName} environment={environment} />
            <div data-slot="app-shell" className="flex h-svh flex-col">
              <SkipLink mainId={mainId} main={main} />
              {environment === undefined ? null : <EnvironmentTop environment={environment} />}
              <SidebarProvider className="min-h-0 flex-1 contain-layout">
                <AppSidebar
                  appName={appName}
                  logo={logo}
                  environment={environment === "prod" ? undefined : environment}
                  header={props.sidebarHeader}
                  footer={props.sidebarFooter}
                  collapsible={props.collapsible ?? "offcanvas"}
                  badges={props.badges}
                  sections={props.sidebarSections}
                />
                <ShellPage environment={environment} header={header} mainId={mainId} main={main}>
                  {children}
                </ShellPage>
              </SidebarProvider>
            </div>
            <CommandPalette commands={allCommands} searchEntities={searchEntities} />
          </PageCrumbProvider>
        </PageCommandsContext>
      </ShortcutProvider>
    </TooltipProvider>
  );
}

export { AppShell };
export type { AppShellProps };
