/* RelativeTime: how long ago an instant was, kept up to date by the page's one clock (shared-clock.ts). */

import { cn } from "cn";
import type { ComponentProps, ReactElement } from "react";

import { dateTimeShown, instantOf } from "./date-time-text.ts";
import { relativeTime } from "./relative-time-text.ts";
import { useSharedNow } from "./shared-clock.ts";

interface RelativeTimeProps extends Omit<ComponentProps<"time">, "children" | "dateTime"> {
  /** The instant as the API sends it, ISO 8601 text with an offset, or as Temporal holds it; `null` shows the
   * formatter's null text. A time that names no instant shows as DateTime shows it. */
  readonly value: Temporal.Instant | string | null | undefined;
  /** Writes `5m`, or `in 5m` for a time ahead, for a column headed Age. */
  readonly short?: boolean | undefined;
}

/** How long ago a time was, such as "5 minutes ago", or how far ahead it is, with the exact time in New York on hover.
 * It is written again every half minute.
 *
 * @use For when something last changed or was seen, where its age matters more than its clock time. For the time
 * itself, use DateTime; for the age of a query's data, QueryState's `staleAfter`.
 * @see DateTime, QueryState
 *
 * @example
 * ```tsx
 * import { RelativeTime } from "@basis/ui";
 *
 * <>
 *   Updated <RelativeTime value="2026-11-06T14:30:00Z" />
 * </>;
 * ```
 */
function RelativeTime({
  className,
  short = false,
  value,
  ...props
}: RelativeTimeProps): ReactElement {
  const now = useSharedNow();
  const exact = dateTimeShown(value, { showZone: true });
  const instant = typeof value === "string" ? instantOf(value) : value;
  const known = instant !== null && instant !== undefined;
  return (
    <time
      data-slot="relative-time"
      dateTime={exact.dateTime}
      title={known ? exact.text : exact.title}
      className={cn("whitespace-nowrap tabular-nums", className)}
      {...props}
    >
      {known ? relativeTime(instant, { now, short }) : exact.text}
    </time>
  );
}

export { RelativeTime };
export type { RelativeTimeProps };
