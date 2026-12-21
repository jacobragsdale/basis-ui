/* StatCard: a dashboard's figure. A label, the value in large tabular figures, its change with an arrow and a sign as
 * well as a colour, and a comparison with a prior figure or a target, on a small card, or a smaller one for a row of
 * many. The value is the app's number component, so it is formatted as anywhere else; the change is formatted here, as
 * a percentage, basis points or a number. */

import { useRender } from "@base-ui/react/use-render";
import { cn } from "cn";
import type { ComponentProps, ReactElement, ReactNode } from "react";

import { Card, CardContent, CardDescription, CardHeader } from "./card.tsx";
import type { NumericValue } from "./num-text.ts";
import { Skeleton } from "./skeleton.tsx";
import { Change, Difference } from "./stat-change.tsx";
import type { DifferenceFormat, StatChange } from "./stat-change.tsx";
import { StatusDot } from "./status-dot.tsx";
import type { StatusDotProps } from "./status-dot.tsx";

/** A figure the value is set beside, such as last month's or the target, and how far the value is from it. */
interface StatComparison extends DifferenceFormat {
  /** What the figure is, such as "Target" or "Prior month". */
  readonly label: string;
  /** The figure, as one of the number components, such as `<Money value={target} abbreviate="M" />`. */
  readonly value: ReactNode;
  /** The value's distance from the figure, as the API sends it, signed and coloured as a change is, without an
   * arrow; none unless set. */
  readonly difference?: NumericValue | undefined;
}

interface StatCardProps extends Omit<ComponentProps<"div">, "children"> {
  /** What the figure is, such as "NAV". */
  readonly label: string;
  /** The figure, as one of the number components, such as `<Money value={nav} abbreviate="M" />`. */
  readonly value: ReactNode;
  /** The figure's status, as a dot before its label and the value's colour, such as `destructive` for failed jobs;
   * `neutral`, the default, shows neither. The label says what the status is of, since a colour alone does not. */
  readonly tone?: NonNullable<StatusDotProps["variant"]> | undefined;
  /** The page the figure opens, as the router's Link: `link={<Link to="/orders" />}`. Its text is the label, and a
   * click anywhere on the card follows it. */
  readonly link?: ReactElement | undefined;
  /** The figure's change, with an arrow and a sign beside its colour. */
  readonly change?: StatChange | undefined;
  /** A figure the value is set beside, such as the target or the prior period's, with the value's signed distance
   * from it. */
  readonly comparison?: StatComparison | undefined;
  /** `default`, or `sm`, a smaller value and tighter spacing, for a row of many figures.
   * @default "default" */
  readonly size?: "default" | "sm" | undefined;
  /** A line under the figure, such as the time it is as of. */
  readonly footnote?: ReactNode;
  /** Shows a skeleton of the figure and its change while the data loads. */
  readonly loading?: boolean | undefined;
}

const valueTones = {
  neutral: "",
  success: "text-success",
  warning: "text-warning",
  info: "text-info",
  destructive: "text-destructive",
};

/** The label, a link over the whole card when the figure opens a page. */
function StatLabel({ label, link }: Pick<StatCardProps, "label" | "link">): ReactElement {
  return useRender({
    defaultTagName: "span",
    props: {
      children: label,
      className: cn(
        link !== undefined &&
          "outline-none after:absolute after:inset-0 after:rounded-xl hover:underline focus-visible:after:outline-solid focus-visible:after:outline focus-visible:after:-outline-offset-(--focus-width) focus-visible:after:outline-ring",
      ),
    },
    render: link,
  });
}

/** The comparison: what the figure is, the figure, and the value's signed distance from it. */
function Comparison({ comparison }: { readonly comparison: StatComparison }): ReactElement {
  const { label, value, difference, ...format } = comparison;
  return (
    <p
      data-slot="stat-card-comparison"
      className="flex flex-wrap items-baseline gap-x-1 text-xs text-muted-foreground"
    >
      <span>{label}</span>
      <span className="font-medium text-foreground tabular-nums">{value}</span>
      {difference === undefined ? null : <Difference {...format} value={difference} />}
    </p>
  );
}

function Loading(): ReactElement {
  return (
    <div className="flex flex-col gap-2" aria-busy="true">
      <Skeleton className="h-7 w-28" />
      <Skeleton className="h-3 w-20" />
    </div>
  );
}

function Details({
  change,
  comparison,
  size,
  footnote,
  loading,
}: Omit<StatCardProps, "label" | "value" | "className">): ReactElement {
  return (
    <div className={cn("flex flex-col", size === "sm" ? "gap-1" : "gap-2")}>
      {loading === true ? <Loading /> : null}
      {loading !== true && change !== undefined ? <Change change={change} /> : null}
      {loading !== true && comparison !== undefined ? <Comparison comparison={comparison} /> : null}
      {footnote === undefined ? null : <p className="text-xs text-muted-foreground">{footnote}</p>}
    </div>
  );
}

/** A dashboard's figure on a small card: its label, its value in large tabular figures, and its change with an arrow, a
 * sign and a colour. `tone` gives it a status, and `link` makes the card open a page.
 *
 * @use For a KPI at the top of a dashboard or a page; `size="sm"` for a row of many. For several figures in one strip,
 * use MetricStrip; for a figure inside a table, the number components; for a chart with axes, parallax's Chart.
 * @see MetricStrip, Card, StatusDot, Money, Pct, Num
 *
 * @example
 * ```tsx
 * import { Money, Num, StatCard } from "@basis/ui";
 * import { Link } from "@tanstack/react-router";
 *
 * <>
 *   <StatCard
 *     label="NAV"
 *     value={<Money value={1_284_500_000} abbreviate="M" />}
 *     change={{ value: 0.021, label: "vs yesterday" }}
 *     comparison={{ label: "Target", value: <Money value={1_300_000_000} abbreviate="M" />, difference: -0.012 }}
 *     footnote="As of the 4:00 p.m. close"
 *   />
 *   <StatCard label="Failed trades" value={<Num value={3} />} tone="destructive" link={<Link to="/trades" />} />
 * </>;
 * ```
 */
function StatCard({
  label,
  value,
  tone = "neutral",
  link,
  change,
  comparison,
  size = "default",
  footnote,
  loading = false,
  className,
  ...props
}: StatCardProps): ReactElement {
  return (
    <Card
      data-slot="stat-card"
      data-stat-size={size}
      size="sm"
      className={cn(size === "sm" ? "min-w-36" : "min-w-48", className)}
      {...props}
    >
      <CardHeader>
        <CardDescription>
          {tone === "neutral" ? (
            <StatLabel label={label} link={link} />
          ) : (
            <StatusDot variant={tone} className="flex">
              <StatLabel label={label} link={link} />
            </StatusDot>
          )}
        </CardDescription>
        {loading ? null : (
          <p
            data-slot="stat-card-value"
            className={cn(
              "font-(--font-weight-heading) tabular-nums",
              size === "sm" ? "text-lg" : "text-2xl",
              valueTones[tone],
            )}
          >
            {value}
          </p>
        )}
      </CardHeader>
      <CardContent>
        <Details
          change={change}
          comparison={comparison}
          size={size}
          footnote={footnote}
          loading={loading}
        />
      </CardContent>
    </Card>
  );
}

export { StatCard };
export type { StatCardProps, StatComparison };
