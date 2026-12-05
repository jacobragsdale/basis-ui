/* Page: one page of an app inside AppShell, its title and what it is for in a header with its actions, and below it
 * the page's content, which either scrolls under the header or fills the window, as a grid or a pivot does. The
 * header can also carry a small label over the title, facts beside it such as badges or an as-of date, and a row of
 * line tabs along its bottom rule, so a page needs no header of its own. */

import { cn } from "cn";
import { useId } from "react";
import type { ReactElement, ReactNode } from "react";

import { usePageCrumb } from "./page-crumb.ts";
import { TypographyEyebrow } from "./typography.ts";

interface PageProps {
  /** The page's title, its one level-1 heading. */
  readonly title: string;
  /** A small label over the title, such as the desk or the kind of record the page shows: "Desk · Rates". */
  readonly eyebrow?: ReactNode;
  /** Facts beside the title, such as a Badge of the record's state or the data's as-of date. */
  readonly meta?: ReactNode;
  /** A line under the title on what the page shows. */
  readonly description?: ReactNode;
  /** A TabsList with `variant="line"`, in its Tabs, set along the header's bottom rule, for a page of several
   * views; the panels go in the page's content. */
  readonly tabs?: ReactNode;
  /** The page's own buttons and menus, at the header's end, such as "Export" or "Book a trade". */
  readonly actions?: ReactNode;
  /** How the content takes the height below the header: `scroll`, a column that scrolls, for cards, forms and small
   * tables; or `fill`, the window's height and no more, for a grid, a pivot or a chart, which fills it and scrolls
   * itself; other content takes the height with `flex-1`.
   * @default "scroll" */
  readonly layout?: "scroll" | "fill";
  /** The page's breadcrumb from its data, such as the bond's name on `/bonds/$security` once its query has it, in
   * place of the route's title; the route's title while it is `undefined`. */
  readonly breadcrumb?: string | undefined;
  /** The page's content, in a column with the theme's gap. */
  readonly children?: ReactNode;
}

/** The page's header: the eyebrow, the title and its facts, the description, the actions, and the tabs along its
 * foot. AppShell moves the focus to the title when the page is shown after another, so the heading takes the focus
 * from script, and shows its ring only to the keyboard. */
function PageHeader({
  titleId,
  title,
  eyebrow,
  meta,
  description,
  tabs,
  actions,
}: Omit<PageProps, "layout" | "breadcrumb" | "children"> & {
  readonly titleId: string;
}): ReactElement {
  return (
    <header
      data-slot="page-header"
      className="flex shrink-0 flex-wrap items-start gap-x-4 gap-y-2 border-b px-5 py-4 has-data-[slot=page-tabs]:pb-0"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        {eyebrow === undefined ? null : <TypographyEyebrow>{eyebrow}</TypographyEyebrow>}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1
            id={titleId}
            tabIndex={-1}
            className="font-display text-2xl font-(--font-weight-heading) outline-none focus-visible:outline-solid focus-visible:outline focus-visible:outline-offset-(--focus-offset) focus-visible:outline-ring"
          >
            {title}
          </h1>
          {meta === undefined ? null : (
            <div data-slot="page-meta" className="flex flex-wrap items-center gap-2">
              {meta}
            </div>
          )}
        </div>
        {description === undefined ? null : (
          <p className="max-w-5xl text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {actions === undefined ? null : (
        <div data-slot="page-actions" className="flex shrink-0 flex-wrap items-center gap-2">
          {actions}
        </div>
      )}
      {tabs === undefined ? null : (
        <div data-slot="page-tabs" className="basis-full">
          {tabs}
        </div>
      )}
    </header>
  );
}

/** In a shell with phone tabs, a phone's document scrolls: a page that scrolls grows with its content, and one that
 * fills takes the window's height, which its grid or chart scrolls inside. */
const fillsOnPhone = "max-md:in-data-[phone=tabs]:h-svh max-md:in-data-[phone=tabs]:flex-none";

/** A page of the app in AppShell: a header with its title, description and actions, and optionally an eyebrow over
 * the title, facts beside it and line tabs along its foot, and its content, which scrolls or fills the window. Its
 * `breadcrumb` titles the last breadcrumb from its data.
 *
 * @use For every page an app's route shows inside AppShell: the shell keeps the sidebar and breadcrumbs, the page its
 * header and content. Give a grid's, pivot's or chart's page `layout="fill"`, and a page of several views `tabs`. For a heading inside a page, use
 * TypographyH2 or a Card's title.
 * @see AppShell, RouteBreadcrumbs, useShortcut, Button
 *
 * @example
 * ```tsx
 * import { Badge, Button, Card, CardContent, Page } from "@basis/ui";
 *
 * // A page that fills the window: its one child takes the height with flex-1, as a grid would.
 * <Page
 *   eyebrow="Rates desk"
 *   title="Trades"
 *   meta={
 *     <Badge variant="success" dot>
 *       Live
 *     </Badge>
 *   }
 *   description="The desk's trades today, newest first."
 *   actions={<Button variant="outline">Export</Button>}
 *   layout="fill"
 * >
 *   <Card className="flex-1">
 *     <CardContent>The trades</CardContent>
 *   </Card>
 * </Page>;
 * ```
 */
function Page({
  title,
  eyebrow,
  meta,
  description,
  tabs,
  actions,
  layout = "scroll",
  breadcrumb,
  children,
}: PageProps): ReactElement {
  usePageCrumb(breadcrumb);
  const titleId = useId();
  const scrolls = layout === "scroll";
  return (
    <div
      data-slot="page"
      data-layout={layout}
      className={cn("flex min-h-0 flex-1 flex-col", !scrolls && fillsOnPhone)}
    >
      <PageHeader
        titleId={titleId}
        title={title}
        eyebrow={eyebrow}
        meta={meta}
        description={description}
        tabs={tabs}
        actions={actions}
      />
      <div
        data-slot="page-content"
        // A column that scrolls takes the focus, so the keyboard can scroll it when nothing in it takes the focus.
        {...(scrolls ? { "aria-labelledby": titleId, role: "region", tabIndex: 0 } : {})}
        className={cn(
          "flex min-h-0 flex-1 flex-col gap-4 p-5",
          scrolls
            ? "overflow-y-auto outline-none *:shrink-0 focus-visible:outline-solid focus-visible:outline focus-visible:-outline-offset-(--focus-width) focus-visible:outline-ring max-md:in-data-[phone=tabs]:overflow-visible"
            : "overflow-hidden",
        )}
        // The side padding the page sets its content in, which a picture that runs edge to edge steps out of.
        style={{ "--gutter": "calc(var(--spacing) * 5)" }}
      >
        {children}
      </div>
    </div>
  );
}

export { Page };
export type { PageProps };
