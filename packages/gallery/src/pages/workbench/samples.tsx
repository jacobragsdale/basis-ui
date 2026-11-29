/* The workbench page's samples that hold JSX: a portfolio's figures for MetricStrip, and a trade's history as Timeline's
 * events. */

import { Bps, DateTime, Money, Num, Pct } from "@basis/ui";
import type { Metric, TimelineEvent } from "@basis/ui";

import { statusLook } from "./fixtures.ts";
import type { Trade } from "./fixtures.ts";

const portfolio: readonly Metric[] = [
  {
    change: { label: "vs yesterday", value: 0.0042 },
    label: "Market value",
    value: <Money value={412_800_000} abbreviate="M" />,
  },
  {
    change: { as: "num", label: "vs yesterday", rising: "loss", value: -2400 },
    label: "DV01",
    value: <Money value={182_400} />,
  },
  {
    change: { as: "bps", decimals: 1, label: "vs yesterday", rising: "loss", value: 0.00035 },
    label: "Yield",
    value: <Pct value={0.04312} decimals={2} />,
  },
  { label: "Duration", value: <Num value={6.42} decimals={2} /> },
  { label: "OAS", value: <Bps value={0.0048} decimals={0} /> },
];

/** A trade's history as the Timeline's events. */
function eventsOf(trade: Trade): readonly TimelineEvent[] {
  return trade.history.map((item) => ({
    actor: item.actor,
    detail: item.detail,
    event: item.event,
    key: item.id,
    status: statusLook[item.status],
    time: <DateTime value={item.at} />,
  }));
}

export { eventsOf, portfolio };
