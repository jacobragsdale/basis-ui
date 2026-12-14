/* MetricStrip: a row of figures, each a small muted label over its value in tabular figures with an optional signed
 * change, split by vertical rules in the edge colour. It fits more figures in view than a row of StatCards, at the head
 * of a page or a record's detail, where everything should be seen at once. The change is written as StatCard's is:
 * an arrow, a sign and a colour that `rising: "loss"` turns round. */

import { cn } from "cn";
import type { ComponentProps, ReactElement, ReactNode } from "react";

import type { VariantProps } from "#vendor/cva/cva.ts";
import { ArrowDownIcon } from "#vendor/lucide/arrow-down.tsx";
import { ArrowUpIcon } from "#vendor/lucide/arrow-up.tsx";

import { cva } from "#vendor/cva/cva.ts";

/** A metric's value by the strip's `size`: `default` a step under StatCard's figure, `sm` for a strip inside a card or
 * a detail's header. */
const metricStripVariants = cva("font-(--font-weight-heading) tracking-heading tabular-nums", {
  variants: {
    size: {
      default: "text-xl",
      sm: "text-base",
    },
  },
  defaultVariants: {
    size: "default",
  },
});
import { bpsText, numText, pctText, signedText } from "./num-text.ts";
import type { Shown } from "./num-text.ts";
import type { StatChange } from "./stat-card.tsx";

/** One figure of the strip. */
interface Metric {
  /** What the figure is, such as "DV01". */
  readonly label: string;
  /** The figure, as one of the number components, such as `<Money value={dv01} />`. */
  readonly value: ReactNode;
  /** Its change, with an arrow and a sign beside its colour, as StatCard's. */
  readonly change?: StatChange | undefined;
  /** A stable key, where two figures share a label; the label unless set. */
  readonly key?: string | undefined;
}

interface MetricStripProps
  extends Omit<ComponentProps<"dl">, "children">, VariantProps<typeof metricStripVariants> {
  /** The figures, in order. */
  readonly metrics: readonly Metric[];
}

/** The change's text by its kind. */
function changeText({ value, as = "pct", decimals }: StatChange): Shown {
  const format = decimals === undefined ? {} : { decimals };
  if (as === "bps") {
    return bpsText(value, format);
  }
  return as === "num" ? numText(value, format) : pctText(value, format);
}

/** The gain colour where the change's direction is the good one, the loss colour where not, and muted for none. */
function toneOf({ direction }: Shown, rising: "gain" | "loss"): string {
  if (direction === "none") {
    return "text-muted-foreground";
  }
  return (direction === "gain") === (rising === "gain") ? "text-gain" : "text-loss";
}

/** A figure's change: an arrow for its direction, its signed text in its colour, and what it is against. */
function MetricChange({ change }: { readonly change: StatChange }): ReactElement {
  const shown = changeText(change);
  return (
    <span data-slot="metric-strip-change" className="flex items-center gap-1 text-xs">
      <span
        data-direction={shown.direction}
        className={cn(
          "flex items-center gap-0.5 font-medium tabular-nums",
          toneOf(shown, change.rising ?? "gain"),
        )}
      >
        {shown.direction === "gain" ? <ArrowUpIcon aria-hidden="true" className="size-3" /> : null}
        {shown.direction === "loss" ? (
          <ArrowDownIcon aria-hidden="true" className="size-3" />
        ) : null}
        {signedText(shown.text, shown.direction)}
      </span>
      {change.label === undefined ? null : (
        <span className="text-muted-foreground">{change.label}</span>
      )}
    </span>
  );
}

/** A row of figures, each a label over its value with an optional change, split by vertical rules.
 *
 * @use For several figures seen at once, such as a portfolio's market value, DV01, yield and duration over its
 * positions, or a trade's figures in its detail. For one headline figure with a trend, use StatCard; for a record's
 * facts that are not figures, DescriptionList.
 * @see StatCard, DescriptionList, SectionHeader, Money, Num, Pct
 *
 * @example
 * ```tsx
 * import { MetricStrip, Money, Num, Pct } from "@basis/ui";
 *
 * <MetricStrip
 *   metrics={[
 *     { label: "Market value", value: <Money value={412_800_000} abbreviate="M" /> },
 *     { label: "DV01", value: <Money value={182_400} />, change: { value: 0.012, label: "vs yesterday" } },
 *     { label: "Yield", value: <Pct value={0.04312} decimals={2} /> },
 *     { label: "Duration", value: <Num value={6.42} decimals={2} /> },
 *   ]}
 * />;
 * ```
 */
function MetricStrip({
  metrics,
  size = "default",
  className,
  ...props
}: MetricStripProps): ReactElement {
  return (
    <dl
      data-slot="metric-strip"
      data-size={size}
      className={cn("flex flex-wrap items-stretch gap-y-3", className)}
      {...props}
    >
      {metrics.map((metric) => (
        <div
          key={metric.key ?? metric.label}
          className="flex min-w-0 flex-col gap-0.5 border-l border-edge px-4 first:border-l-0 first:pl-0"
        >
          <dt className="text-xs text-muted-foreground">{metric.label}</dt>
          <dd className="flex flex-col gap-0.5">
            <span className={metricStripVariants({ size })}>{metric.value}</span>
            {metric.change === undefined ? null : <MetricChange change={metric.change} />}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export { MetricStrip };
export type { Metric, MetricStripProps };
