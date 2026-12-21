/* The line under a grid that says where its numbers come from: the dataset, the rows shown, when the data is from,
 * values the load turned blank, and a failed refresh. Stale data is wrong data, so the bar never makes data look newer
 * than it is: it shows the date the page says the data is for, or else when the source was read and how long ago, and
 * with neither it shows no "as of" at all, never the time the browser loaded the table, which About this data lists
 * apart. While a first load arrives it says how many rows are still to come, so the rows so far, and what they sum
 * to, never read as the whole table; while a reload arrives, how far it has read. While numbers are selected it reads them as a spreadsheet's status bar does: their mean, smallest, largest,
 * sum and count. */

import { Badge, Button, InfoIcon, Popover, PopoverContent, PopoverTrigger } from "@basis/ui";
import { cn } from "cn";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";

import type { LoadProgress } from "#engine/limits.ts";
import type { TableStatus } from "#proto/parallax_pb.ts";
import type { Dataset } from "#react/use-dataset.ts";

import {
  asOfDate,
  asOfOf,
  asOfText,
  detailsOf,
  isStale,
  loadingText,
  nansOf,
  refreshOf,
  rowsText,
} from "./status.ts";
import type { AsOf, Refreshed } from "./status.ts";
import { useNow } from "./clock.ts";
import { RefreshBadge } from "./refresh-badge.tsx";
import type { Figure } from "./summary.ts";

/** How long "Copied" stays shown on a clicked reading figure. */
const copiedFeedbackMs = 1500;

interface StatusBarProps {
  /** The dataset: its name, where its load stands while one is under way, and why its latest reload failed. */
  readonly dataset: Pick<Dataset, "name" | "progress"> & Refreshed;
  /** Rows in the view, or null while it opens. */
  readonly viewRows: number | null;
  /** When the source was read, in microseconds since the epoch; 0 when the source gave no time. */
  readonly sourceAsOf: bigint | null;
  /** The date the data is for, as `YYYY-MM-DD`, as the page gives it; checked here, and one that is not a date shows
   * why in its place. */
  readonly asOf: string | undefined;
  readonly status: TableStatus | null;
  /** A short note, such as the result of a copy. */
  readonly message: string;
  /** How many rows are chosen, or null when the grid does not choose rows. */
  readonly selectedRows: number | null;
  /** The reading of the numbers selected; empty for none. */
  readonly reading: readonly Figure[];
  /** Age in milliseconds after which the source timestamp is highlighted as stale. */
  readonly staleAfter?: number | undefined;
}

/** What the status bar's About this data says. */
function About({
  items,
}: {
  readonly items: readonly { readonly term: string; readonly value: string }[];
}): ReactNode {
  return (
    <Popover>
      <PopoverTrigger
        render={<Button variant="ghost" size="icon-xs" aria-label="About this data" />}
      >
        <InfoIcon />
      </PopoverTrigger>
      <PopoverContent side="top" align="end" aria-label="About this data" className="w-auto">
        <dl data-slot="grid-about" className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
          {items.map((item) => (
            <div key={item.term} className="contents">
              <dt className="text-muted-foreground">{item.term}</dt>
              <dd>{item.value}</dd>
            </div>
          ))}
        </dl>
      </PopoverContent>
    </Popover>
  );
}

/** Copies one status-bar summary value to the clipboard when clicked. */
async function writeFigure(
  value: string,
  onCopied: (label: string) => void,
  label: string,
): Promise<void> {
  if (typeof navigator === "undefined" || navigator.clipboard === undefined) {
    return;
  }
  try {
    await navigator.clipboard.writeText(value);
    onCopied(label);
  } catch {
    // Clipboard may be blocked outside a secure context.
  }
}

function clearCopiedSoon(clear: () => void): () => void {
  const timer = setTimeout(clear, copiedFeedbackMs);
  return (): void => {
    clearTimeout(timer);
  };
}

/** The reading of the numbers selected, each figure's value in the text colour beside its muted name. Clicking a
 * figure copies its value. A narrower status bar drops the extremes, then the count, then the mean, and keeps the sum;
 * the whole reading is its title, and what a screen reader reads. */
function Reading({ figures }: { readonly figures: readonly Figure[] }): ReactNode {
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(
    () =>
      copied === null
        ? undefined
        : clearCopiedSoon(() => {
            setCopied(null);
          }),
    [copied],
  );
  if (figures.length === 0) {
    return null;
  }
  const spoken = figures.map((figure) => `${figure.label} ${figure.value}`).join(", ");
  return (
    <output
      data-slot="grid-status-reading"
      aria-label="Selected numbers"
      title={spoken}
      className="flex min-w-0 gap-2.5 overflow-hidden tabular-nums"
    >
      <span className="sr-only">{spoken}</span>
      {figures.map((figure) => (
        <button
          key={figure.label}
          type="button"
          title={`Copy ${figure.label}: ${figure.value}`}
          aria-label={`Copy ${figure.label} ${figure.value}`}
          onClick={() => {
            writeFigure(figure.value, setCopied, figure.label).catch(reportError);
          }}
          className={cn(
            "shrink-0 cursor-pointer rounded-sm px-0.5 text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
            figure.from === "small" && "@max-2xl:hidden",
            figure.from === "medium" && "@max-3xl:hidden",
            figure.from === "wide" && "@max-4xl:hidden",
          )}
        >
          {figure.label}{" "}
          <span className="text-foreground">
            {copied === figure.label ? "Copied" : figure.value}
          </span>
        </button>
      ))}
    </output>
  );
}

/** How many rows are chosen, when any are. */
function Chosen({ count }: { readonly count: number | null }): ReactNode {
  return count === null || count === 0 ? null : (
    <span data-slot="grid-status-selected" className="text-foreground tabular-nums">
      {`${count.toLocaleString("en-US")} selected`}
    </span>
  );
}

/** When the data is from: the page's date, or else when the source was read and how long ago; or, for a date that is
 * not one, why, in its place, as a layout the engine refuses shows its reason. */
function DataTime({
  date,
  read,
  staleAfter,
}: {
  readonly date: string | undefined;
  readonly read: AsOf | null;
  readonly staleAfter?: number | undefined;
}): ReactNode {
  const checked = asOfDate(date);
  // The clock ticks only for an age: a page's date, or no time at all, never changes.
  const now = useNow(checked.ok && checked.date === null && read !== null);
  if (!checked.ok) {
    return (
      <output
        data-slot="grid-status-as-of-error"
        title={checked.reason}
        className="min-w-0 truncate text-destructive"
      >
        {checked.reason}
      </output>
    );
  }
  const dated = asOfText(checked.date, read, now);
  if (dated === null) {
    return null;
  }
  const stale = checked.date === null && isStale(read, now, staleAfter);
  return (
    <span
      data-slot="grid-status-age"
      data-stale={stale || undefined}
      title={dated.title}
      className={stale ? "font-medium text-warning" : undefined}
    >
      {stale ? `${dated.text} (stale)` : dated.text}
    </span>
  );
}

/** The rows the view shows, and, while a load arrives, the rows still to come or how far a reload has read. */
function Rows({
  rows,
  progress,
}: {
  readonly rows: string;
  readonly progress: LoadProgress | null;
}): ReactNode {
  const loading = loadingText(progress);
  return (
    <>
      <span data-slot="grid-status-rows" className="tabular-nums">
        {rows}
      </span>
      {loading === null ? null : (
        <span data-slot="grid-status-loading" className="tabular-nums">
          {loading}
        </span>
      )}
    </>
  );
}

/** The grid's status bar. */
function StatusBar({
  dataset,
  viewRows,
  sourceAsOf,
  asOf: date,
  status,
  message,
  selectedRows,
  reading,
  staleAfter,
}: StatusBarProps): ReactNode {
  const rows = rowsText(viewRows);
  const asOf = asOfOf(sourceAsOf);
  const nans = nansOf(status);
  const refresh = refreshOf(dataset, status);
  return (
    <div
      data-slot="grid-status"
      className="@container flex min-h-6 items-center gap-3 border-t bg-muted px-2 text-xs whitespace-nowrap text-muted-foreground"
    >
      <span data-slot="grid-status-dataset">{dataset.name}</span>
      <Rows rows={rows} progress={dataset.progress} />
      <Chosen count={selectedRows} />
      <DataTime date={date} read={asOf} staleAfter={staleAfter} />
      {nans === null ? null : (
        <Badge variant="warning" title={nans.title}>
          {nans.text}
        </Badge>
      )}
      <RefreshBadge refresh={refresh} />
      <output data-slot="grid-status-message" className="flex-1 truncate" title={message}>
        {message}
      </output>
      <Reading figures={reading} />
      <About items={detailsOf({ asOf, dataset: dataset.name, refresh, rows, status })} />
    </div>
  );
}

export { StatusBar };
