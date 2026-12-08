/* DescriptionList: a detail page's facts, such as a bond's terms: each a term and its value, the terms in the muted
 * colour beside or above their values, or in a dense grid of aligned columns, in one column of facts or several. A
 * value that is a number lines up by place, in tabular figures, as the body's are. */

import { cn } from "cn";
import type { ComponentProps, ReactElement, ReactNode } from "react";

/** One fact: its term, and its value. */
interface DescriptionItem {
  readonly term: ReactNode;
  readonly description: ReactNode;
  /** A stable key, where the term is not text; the term's text unless set. */
  readonly key?: string | undefined;
}

/** The grid's columns for each count, one on a narrow screen. */
const columnClasses = {
  1: "grid-cols-1",
  2: "md:grid-cols-2",
  3: "md:grid-cols-2 xl:grid-cols-3",
} as const;

type Layout = "beside" | "above" | "grid";

/** Each layout's row: the term beside its value at the row's ends, above it, or in the grid's two columns. */
const itemClasses: Readonly<Record<Layout, string>> = {
  above: "flex min-w-0 flex-col gap-x-4 gap-y-1 border-b border-edge py-2 last:border-b-0",
  beside:
    "flex min-w-0 items-baseline justify-between gap-x-4 gap-y-1 border-b border-edge py-2 last:border-b-0",
  grid: "grid min-w-0 grid-cols-3 items-baseline gap-x-3 border-b border-edge py-1 last:border-b-0",
};

const termClasses: Readonly<Record<Layout, string>> = {
  above: "shrink-0 text-muted-foreground",
  beside: "shrink-0 text-muted-foreground",
  grid: "col-span-1 truncate text-xs text-muted-foreground",
};

const descriptionClasses: Readonly<Record<Layout, string>> = {
  above: "min-w-0 font-medium",
  beside: "min-w-0 text-right font-medium",
  grid: "col-span-2 min-w-0 font-medium break-words tabular-nums",
};

interface DescriptionListProps extends Omit<ComponentProps<"dl">, "children"> {
  /** The facts, in order. */
  readonly items: readonly DescriptionItem[];
  /** How many columns of facts it lays out in; one unless set, and at most three. */
  readonly columns?: keyof typeof columnClasses | undefined;
  /** Each term beside its value, the default, with the value at the row's end; above it, for long values or a
   * narrow panel; or `grid`, a dense property grid with the terms in one column and the values aligned in the next,
   * starting at one edge, for a record's many fields. */
  readonly layout?: Layout | undefined;
}

/** A list of facts, each a term and its value. `layout="grid"` sets them as a dense property grid.
 *
 * @use For a detail page's facts, such as a bond's coupon, maturity and issuer, or an order's fields once placed;
 * `layout="grid"` for a record of many fields in a side panel. For
 * rows of like things, use Table or DataTable; for a figure with its change, StatCard.
 * @see Table, StatCard, Card, Money, DateTime
 *
 * @example
 * ```tsx
 * import { DescriptionList, Money, Pct } from "@basis/ui";
 *
 * <DescriptionList
 *   columns={2}
 *   items={[
 *     { term: "Coupon", description: <Pct value={0.04125} decimals={3} /> },
 *     { term: "Maturity", description: "2036-05-15" },
 *     { term: "Outstanding", description: <Money value={42_000_000_000} abbreviate="B" /> },
 *     { term: "Day count", description: "30/360" },
 *   ]}
 * />;
 * ```
 */
function DescriptionList({
  items,
  columns = 1,
  layout = "beside",
  className,
  ...props
}: DescriptionListProps): ReactElement {
  return (
    <dl
      data-slot="description-list"
      data-layout={layout}
      className={cn(
        "grid gap-x-8 text-sm",
        layout === "grid" ? "gap-y-0" : "gap-y-2",
        columnClasses[columns],
        className,
      )}
      {...props}
    >
      {items.map((item, index) => (
        <div
          key={item.key ?? (typeof item.term === "string" ? item.term : String(index))}
          className={itemClasses[layout]}
        >
          <dt className={termClasses[layout]}>{item.term}</dt>
          <dd className={descriptionClasses[layout]}>{item.description}</dd>
        </div>
      ))}
    </dl>
  );
}

export { DescriptionList };
export type { DescriptionItem, DescriptionListProps };
