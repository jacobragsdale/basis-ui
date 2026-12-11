/* MarketStatusBadge: shows whether a fixed-income or equity calendar (SIFMA, NYSE or TARGET2) is open, on an early
 * close, or closed, together with the next close or open time. Refreshes every minute while mounted. */

import { useEffect, useState } from "react";
import type { ReactElement } from "react";

import type { Calendar } from "#dates/calendar.ts";
import { nyse } from "#dates/nyse.ts";
import { sifma } from "#dates/sifma.ts";
import { marketStatus } from "#dates/status.ts";
import type { MarketStatus } from "#dates/status.ts";
import { target2 } from "#dates/target2.ts";

import { Badge } from "./badge.tsx";

/** Supported market calendar names or a custom `Calendar`. */
type MarketCalendar = "sifma" | "nyse" | "target2" | Calendar;

interface MarketStatusBadgeProps {
  /** Which market calendar to track: `"sifma"` (US bond market, default), `"nyse"`, `"target2"`, or a Calendar.
   * @default "sifma" */
  readonly calendar?: MarketCalendar | undefined;
  /** Short label before the status, such as `"SIFMA"`; inferred from the calendar unless set. */
  readonly label?: string | undefined;
  /** Fixes the current instant for tests or historical snapshots instead of ticking live. */
  readonly now?: Temporal.Instant | undefined;
  /** Places the badge in a header or toolbar. */
  readonly className?: string | undefined;
}

const refreshMs = 60_000;

const calendarsByName: Readonly<
  Record<"sifma" | "nyse" | "target2", { readonly calendar: Calendar; readonly label: string }>
> = {
  nyse: { calendar: nyse, label: "NYSE" },
  sifma: { calendar: sifma, label: "SIFMA" },
  target2: { calendar: target2, label: "TARGET2" },
};

function resolveCalendar(given: MarketCalendar): {
  readonly calendar: Calendar;
  readonly label: string;
} {
  if (typeof given === "string") {
    return calendarsByName[given];
  }
  return { calendar: given, label: given.name };
}

function shortTime(zoned: Temporal.ZonedDateTime): string {
  const hour = String(zoned.hour).padStart(2, "0");
  const minute = String(zoned.minute).padStart(2, "0");
  const zone = zoned.timeZoneId === "America/New_York" ? "ET" : zoned.timeZoneId;
  return `${hour}:${minute} ${zone}`;
}

function statusText(
  label: string,
  status: MarketStatus,
): {
  readonly text: string;
  readonly variant: "success" | "warning" | "secondary";
} {
  if (status.state === "open") {
    return {
      text: `${label} Open · closes ${shortTime(status.nextClose)}`,
      variant: "success",
    };
  }
  if (status.state === "early-close") {
    return {
      text: `${label} Early close · ${shortTime(status.nextClose)}`,
      variant: "warning",
    };
  }
  return {
    text: `${label} Closed · opens ${shortTime(status.nextOpen)}`,
    variant: "secondary",
  };
}

function startMarketClock(onTick: (now: Temporal.Instant) => void): () => void {
  const timer = setInterval(() => {
    onTick(Temporal.Now.instant());
  }, refreshMs);
  return (): void => {
    clearInterval(timer);
  };
}

/** Shows live market-hours status (open, early close, or closed) for SIFMA, NYSE, or TARGET2 with the next close or
 * open time, refreshed every minute.
 *
 * @use In an AppShell header or Page meta slot on trading, blotter, and settlement views so bond holidays and 2 p.m.
 * early closes stay visible at a glance.
 * @see Badge, AsOfDatePicker, DatePicker
 *
 * @example
 * ```tsx
 * import { MarketStatusBadge } from "@basis/ui";
 *
 * <MarketStatusBadge calendar="sifma" />;
 * ```
 */
function MarketStatusBadge({
  calendar = "sifma",
  label,
  now: fixedNow,
  className,
}: MarketStatusBadgeProps): ReactElement {
  const [liveNow, setLiveNow] = useState(() => Temporal.Now.instant());
  useEffect(() => (fixedNow === undefined ? startMarketClock(setLiveNow) : undefined), [fixedNow]);
  const resolved = resolveCalendar(calendar);
  const status = marketStatus(fixedNow ?? liveNow, { calendar: resolved.calendar });
  const shown = statusText(label ?? resolved.label, status);
  return (
    <Badge
      data-slot="market-status-badge"
      data-market-state={status.state}
      variant={shown.variant}
      dot
      className={className}
    >
      {shown.text}
    </Badge>
  );
}

export { MarketStatusBadge };
export type { MarketCalendar, MarketStatusBadgeProps };
