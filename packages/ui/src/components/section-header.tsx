/* SectionHeader: the heading of a group of cards or panels within a page, between the page's header and its rows: a
 * title a step under the page's, by weight more than size, with an optional count beside it, a line of description
 * under it, and the section's actions at its end. It draws no rule and no surface, so the rows under it carry the
 * page's structure. */

import { cn } from "cn";
import type { ComponentProps, ReactElement, ReactNode } from "react";

interface SectionHeaderProps extends Omit<ComponentProps<"div">, "title"> {
  /** The section's title, such as "Open orders". */
  readonly title: ReactNode;
  /** A line under the title, such as what the section holds or the time it is as of. */
  readonly description?: ReactNode;
  /** How many things the section holds, shown beside the title in tabular figures, such as an `<Num>` or a number. */
  readonly count?: ReactNode;
  /** The section's actions, at the header's end, such as a Button or a ButtonGroup. */
  readonly actions?: ReactNode;
  /** The heading's level: `h2`, the default, under the page's title, or `h3` for a section within a section. */
  readonly level?: "h2" | "h3" | undefined;
}

/** The heading of a group of cards or panels within a page, with an optional count, description and actions.
 *
 * @use For the title over a row of cards or a panel within a Page, such as "Positions" over the positions' cards. For
 * the page's own title, Page's; for a card's, CardTitle.
 * @see Page, Card, MetricStrip, Button
 *
 * @example
 * ```tsx
 * import { Button, SectionHeader } from "@basis/ui";
 *
 * <SectionHeader
 *   title="Open orders"
 *   count={12}
 *   description="Working on the desk, as of 2:15 p.m."
 *   actions={
 *     <Button variant="outline" size="sm">
 *       New order
 *     </Button>
 *   }
 * />;
 * ```
 */
function SectionHeader({
  title,
  description,
  count,
  actions,
  level = "h2",
  className,
  ...props
}: SectionHeaderProps): ReactElement {
  const Heading = level;
  return (
    <div
      data-slot="section-header"
      className={cn("flex flex-wrap items-end justify-between gap-x-4 gap-y-2", className)}
      {...props}
    >
      <div className="flex min-w-0 flex-col gap-0.5">
        <div className="flex items-baseline gap-2">
          <Heading className="min-w-0 font-display text-base font-(--font-weight-heading) tracking-heading">
            {title}
          </Heading>
          {count === undefined ? null : (
            <span
              data-slot="section-header-count"
              className="text-sm font-medium text-muted-foreground tabular-nums"
            >
              {count}
            </span>
          )}
        </div>
        {description === undefined ? null : (
          <p className="text-sm text-muted-foreground">{description}</p>
        )}
      </div>
      {actions === undefined ? null : (
        <div data-slot="section-header-actions" className="flex shrink-0 items-center gap-2">
          {actions}
        </div>
      )}
    </div>
  );
}

export { SectionHeader };
export type { SectionHeaderProps };
