/* A figure's change, as StatCard and MetricStrip write it: an arrow and a sign as well as a colour, so the direction
 * never rests on the colour alone, and a colour that `rising: "loss"` turns round. */

import { cn } from "cn";
import { ArrowDownIcon, ArrowUpIcon } from "lucide-react";
import type { ReactElement } from "react";

import { bpsText, numText, pctText, signedText } from "./num-text.ts";
import type { NumericValue, Shown } from "./num-text.ts";

/** How a signed difference is written and coloured. */
interface DifferenceFormat {
  /** How it is written: a percentage, the default, basis points, or a number like the value's. */
  readonly as?: "pct" | "bps" | "num" | undefined;
  /** Digits after the point; the format's default unless set. */
  readonly decimals?: number | undefined;
  /** Which colour a rise takes: the gain colour, or the loss colour, as a rising yield or a rising loss is to the desk. */
  readonly rising?: "gain" | "loss" | undefined;
}

/** A figure's change, and how to show it. */
interface StatChange extends DifferenceFormat {
  /** The change, as the API sends it: a fraction for `pct`, such as 0.021 for 2.1%. */
  readonly value: NumericValue;
  /** What it is measured against, such as "vs yesterday". */
  readonly label?: string | undefined;
}

const texts = { bps: bpsText, num: numText, pct: pctText };

/** The gain colour where the difference's direction is the good one, the loss colour where not, and muted for none. */
function toneOf({ direction }: Shown, rising: "gain" | "loss"): string {
  if (direction === "none") {
    return "text-muted-foreground";
  }
  return direction === rising ? "text-gain" : "text-loss";
}

/** A signed difference in the colour its direction means here, after an arrow when `arrow` asks for one. */
function Difference({
  value,
  as = "pct",
  decimals,
  rising = "gain",
  arrow = false,
}: DifferenceFormat & {
  readonly value: NumericValue;
  readonly arrow?: boolean;
}): ReactElement {
  const shown = texts[as](value, decimals === undefined ? {} : { decimals });
  const Arrow = shown.direction === "gain" ? ArrowUpIcon : ArrowDownIcon;
  return (
    <span
      data-direction={shown.direction}
      className={cn(
        "inline-flex items-center gap-0.5 font-medium tabular-nums",
        toneOf(shown, rising),
      )}
    >
      {arrow && shown.direction !== "none" ? <Arrow aria-hidden="true" className="size-3" /> : null}
      {signedText(shown.text, shown.direction)}
    </span>
  );
}

/** A figure's change: its difference with an arrow, and what it is measured against. */
function Change({ change: { label, ...change } }: { readonly change: StatChange }): ReactElement {
  return (
    <span data-slot="stat-change" className="flex items-center gap-1 text-xs">
      <Difference {...change} arrow />
      {label === undefined ? null : <span className="text-muted-foreground">{label}</span>}
    </span>
  );
}

export { Change, Difference };
export type { DifferenceFormat, StatChange };
