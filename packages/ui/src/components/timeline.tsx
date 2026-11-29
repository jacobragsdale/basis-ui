/* Timeline: what happened to a record, such as a trade's lifecycle or an audit history, as a vertical list of events
 * in order, each with its time, who did it, what happened and a StatusDot on a line that joins them. It is an ordered
 * list, so a screen reader counts the events; each event's status is named by its dot's label. */

import { cn } from "cn";
import type { ComponentProps, ReactElement, ReactNode } from "react";

import type { VariantProps } from "#vendor/cva/cva.ts";

import { statusDotVariants } from "./status-dot-variants.ts";

/** An event's status: its dot's colour, and the name a screen reader reads for it. */
interface TimelineStatus extends VariantProps<typeof statusDotVariants> {
  /** The status's name, such as "Settled", read where the dot is. */
  readonly label: string;
}

/** One event of the timeline. */
interface TimelineEvent {
  /** A stable key, such as the event's id. */
  readonly key: string;
  /** When it happened, as a DateTime, such as `<DateTime value={event.at} />`. */
  readonly time: ReactNode;
  /** What happened, such as "Allocated to three accounts". */
  readonly event: ReactNode;
  /** Who or what did it, such as a person's name or "Settlement service". */
  readonly actor?: ReactNode;
  /** More about it, under the event, such as a comment or the fields it changed. */
  readonly detail?: ReactNode;
  /** Its status, shown as a StatusDot on the line; a neutral dot, unnamed, unless set. */
  readonly status?: TimelineStatus | undefined;
}

interface TimelineProps extends Omit<ComponentProps<"ol">, "children"> {
  /** The events, in the order they are shown: oldest first for a lifecycle, newest first for a feed. */
  readonly events: readonly TimelineEvent[];
}

/** The event's dot: its status's, named by its label, or a neutral one that names nothing. */
function EventDot({ status }: { readonly status: TimelineStatus | undefined }): ReactElement {
  if (status === undefined) {
    return <span aria-hidden="true" className={statusDotVariants({ variant: "neutral" })} />;
  }
  return (
    <span
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- a dot drawn by CSS cannot be an <img>; role="img" lets its aria-label name it.
      role="img"
      aria-label={status.label}
      data-variant={status.variant ?? "neutral"}
      className={statusDotVariants({ variant: status.variant })}
    />
  );
}

/** A vertical list of events, each with its time, actor, what happened and a status dot, on a line that joins them.
 *
 * @use For what happened to one record, such as a trade's booking, allocation, confirmation and settlement, or a
 * record's audit history, in a detail panel or a card. For many records' events to sort and filter, use DataTable; for
 * a passing notice, Toast.
 * @see StatusDot, DateTime, Card, MasterDetail
 *
 * @example
 * ```tsx
 * import { DateTime, Timeline } from "@basis/ui";
 *
 * <Timeline
 *   aria-label="Trade history"
 *   events={[
 *     {
 *       key: "booked",
 *       time: <DateTime value="2026-11-06T14:30:00Z" />,
 *       actor: "A. Trader",
 *       event: "Booked",
 *       status: { variant: "info", label: "Booked" },
 *     },
 *     {
 *       key: "settled",
 *       time: <DateTime value="2026-11-09T15:02:00Z" />,
 *       actor: "Settlement service",
 *       event: "Settled at DTC",
 *       status: { variant: "success", label: "Settled" },
 *     },
 *   ]}
 * />;
 * ```
 */
function Timeline({ events, className, ...props }: TimelineProps): ReactElement {
  return (
    <ol data-slot="timeline" className={cn("flex flex-col text-sm", className)} {...props}>
      {events.map((item) => (
        <li key={item.key} data-slot="timeline-event" className="group/event flex gap-3">
          <div className="relative flex w-2 justify-center">
            <span
              aria-hidden="true"
              className="absolute inset-y-0 w-px bg-border group-first/event:top-2 group-last/event:bottom-auto group-last/event:h-2"
            />
            <span className="relative mt-2 flex">
              <EventDot status={item.status} />
            </span>
          </div>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5 pb-4 group-last/event:pb-0">
            <p className="font-medium">{item.event}</p>
            <p className="flex flex-wrap gap-x-2 text-xs text-muted-foreground">
              <span className="tabular-nums">{item.time}</span>
              {item.actor === undefined ? null : <span>{item.actor}</span>}
            </p>
            {item.detail === undefined ? null : (
              <div className="text-muted-foreground">{item.detail}</div>
            )}
          </div>
        </li>
      ))}
    </ol>
  );
}

export { Timeline };
export type { TimelineEvent, TimelineProps, TimelineStatus };
