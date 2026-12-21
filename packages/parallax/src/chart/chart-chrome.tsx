/* The chrome around a chart's canvas, from @basis/ui's components: the legend, whose toggles hide and show series,
 * and the status line. */

import { Toggle } from "@basis/ui";
import { cn } from "cn";
import type { ReactNode } from "react";

import { RefreshBadge } from "#grid/refresh-badge.tsx";
import type { Refresh } from "#grid/status.ts";

import type { LegendEntry } from "./model-types.ts";

interface ChartLegendProps {
  readonly entries: readonly LegendEntry[];
  readonly onToggle: (entry: LegendEntry) => void;
  /** Beside a big pie the legend is a column: key, label, and the share right-aligned. */
  readonly beside: boolean;
}

/** The legend: a toggle per series, pressed while the series is shown. */
function ChartLegend({ entries, onToggle, beside }: ChartLegendProps): ReactNode {
  return (
    <fieldset
      data-slot="chart-legend"
      className={cn("flex flex-wrap gap-x-1 gap-y-0.5", beside && "flex-col flex-nowrap")}
    >
      <legend className="sr-only">Series</legend>
      {entries.map((entry) => (
        <Toggle
          key={entry.label}
          size="sm"
          pressed={!entry.hidden}
          onPressedChange={() => {
            onToggle(entry);
          }}
          className={cn(beside && "w-full")}
        >
          <span
            aria-hidden="true"
            style={{ "--key": entry.color }}
            className={cn(
              "shrink-0 bg-(--key)",
              entry.shape === "line" && "h-0.5 w-3.5 rounded-full",
              entry.shape === "rect" && "size-2.5 rounded-sm",
              entry.shape === "dot" && "size-2.5 rounded-full",
              entry.hidden && "opacity-40",
            )}
          />
          <span
            className={cn("flex-1 text-left", entry.hidden && "text-muted-foreground line-through")}
          >
            {entry.label}
          </span>
          {entry.note === undefined || entry.note === "" ? null : (
            <span className="text-muted-foreground tabular-nums">{entry.note}</span>
          )}
        </Toggle>
      ))}
    </fieldset>
  );
}

/** How many entries a small chart's legend lists before it says how many more there are. */
const compactEntries = 4;

/** A small chart's legend: each series' or slice's key and label in small type, the first few and how many more, so a
 * tile's chart still says what its marks are. It toggles nothing: a tile has no room for buttons. */
function CompactLegend({ entries }: { readonly entries: readonly LegendEntry[] }): ReactNode {
  const listed = entries.slice(0, compactEntries);
  const more = entries.length - listed.length;
  return (
    <ul
      data-slot="chart-legend"
      aria-label="Series"
      className="flex min-w-0 flex-wrap gap-x-2 text-xs text-muted-foreground"
    >
      {listed.map((entry) => (
        <li key={entry.label} className="flex min-w-0 items-center gap-1">
          <span
            aria-hidden="true"
            style={{ "--key": entry.color }}
            className={cn(
              "shrink-0 bg-(--key)",
              entry.shape === "line" ? "h-0.5 w-2.5 rounded-full" : "size-2 rounded-full",
            )}
          />
          <span className="truncate text-foreground">{entry.label}</span>
          {entry.note === undefined || entry.note === "" ? null : (
            <span className="tabular-nums">{entry.note}</span>
          )}
        </li>
      ))}
      {more > 0 ? <li>+{more} more</li> : null}
    </ul>
  );
}

interface ChartStatusProps {
  readonly dataset: string;
  /** The dataset's latest refresh, when it failed. */
  readonly refresh: Refresh | null;
  /** The summary's element, which the chart writes as it draws. */
  readonly summaryRef: (element: HTMLElement | null) => void;
  /** The as-of time's element, which the chart writes from its frames. */
  readonly asOfRef: (element: HTMLElement | null) => void;
}

/** The line under a chart that says where its numbers come from: the dataset, what is drawn, a refresh that failed, and
 * when the source was read. */
function ChartStatus({ dataset, refresh, summaryRef, asOfRef }: ChartStatusProps): ReactNode {
  return (
    <div
      data-slot="chart-status"
      className="flex min-h-6 items-center gap-3 overflow-hidden border-t px-2 text-xs whitespace-nowrap text-muted-foreground"
    >
      <span>{dataset}</span>
      <span ref={summaryRef} data-slot="chart-summary" className="tabular-nums" />
      <RefreshBadge refresh={refresh} />
      <span ref={asOfRef} data-slot="chart-as-of" className="ml-auto tabular-nums" />
    </div>
  );
}

export { ChartLegend, ChartStatus, CompactLegend };
export type { ChartLegendProps, ChartStatusProps };
