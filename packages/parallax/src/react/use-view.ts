/* `useView()`: a view of a dataset, as a layout describes it, and what the engine sends for it. */

import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";

import type { ParallaxClient } from "#engine/client.ts";
import type { ViewHandle } from "#engine/view.ts";
import type { ChartWindow, Viewport } from "#engine/view-types.ts";
import type { ChartFrameData } from "#frame/chart-data.ts";
import type { FrameData } from "#frame/frame.ts";
import { checkLayout } from "#layout/layout.ts";
import type { Layout, LayoutInput } from "#layout/layout.ts";
import type { AnyRow, LayoutFor } from "#layout/typed.ts";

import { ViewAttempt } from "./attempt.ts";
import type { ChartSink, FrameSink, Opened, Opening, Report, Sinks } from "./attempt.ts";
import { useParallaxClient } from "./context.ts";
import { reportUncaught } from "./current.ts";
import { useLatest } from "./latest.ts";
import type { Dataset } from "./use-dataset.ts";
import { viewStateOf } from "./view-state.ts";
import type { ViewState } from "./view-state.ts";

/** What a view asks the engine for besides its layout. */
interface ViewOptions {
  /** The rows and data columns to fetch: by default the first 100 rows of up to 100 columns. Null asks for none, as
   * a chart the engine reduces, such as a line or a scatter, must: it has no rows, and the engine refuses a
   * viewport for it. */
  readonly viewport?: Viewport | null;
  /** For a chart the engine reduces, such as a line or a scatter: the part to reduce and the plot's size. */
  readonly chartWindow?: ChartWindow;
  /** Takes each reduction of the view's chart, with the view it is of, in place of the state's `chart`, which then
   * stays null, so a chart can paint its frames without a React render each. */
  readonly onChart?: (chart: ChartFrameData, handle: ViewHandle) => void;
  /**
   * Takes each frame in place of `frame`, which then stays null, so that a component that draws frames as they
   * arrive, such as a grid scrolling at 60 frames a second, renders only when it chooses to. The newest function given
   * takes each frame; a new one reopens nothing.
   */
  readonly onFrame?: (frame: FrameData) => void;
  /** Waits for the dataset's first load whole before the view opens, as a chart does, which has nowhere to say that
   * more rows are coming. Without it, a view opens on a first load's first rows and sees more as they arrive. */
  readonly whole?: boolean;
}

/** A view as `useView` returns it. */
interface View extends ViewState {
  /** The layout with every default filled in, or null when it is not a valid layout. */
  readonly layout: Layout | null;
  /** The open view, for what a component asks of it directly, such as scrolling, fetching rows to copy, or measuring;
   * null until it opens. */
  readonly handle: ViewHandle | null;
}

const defaultViewport: Viewport = { columnCount: 100, firstColumn: 0, firstRow: 0, rowCount: 100 };

/** What the view's effects need: the dataset and engine it opens on, whether it can, and the newest of what it
 * opens with. */
interface Target {
  readonly client: ParallaxClient;
  readonly name: string;
  readonly key: string;
  readonly ready: boolean;
  readonly latestRef: RefObject<Opening | null>;
  readonly sinks: Sinks;
}

/** Opens the view whenever its dataset, its engine or whether it can open changes, closing the one before. Returns
 * the attempt running, for a refused view to open again. */
function useOpen(target: Target, report: Report): RefObject<ViewAttempt | null> {
  const { client, name, key, ready, latestRef, sinks } = target;
  const attemptRef = useRef<ViewAttempt | null>(null);
  useEffect(() => {
    if (!ready || latestRef.current === null) {
      return (): void => undefined;
    }
    const run = new ViewAttempt(key, report, sinks);
    attemptRef.current = run;
    run.open(client, name, latestRef).catch(reportUncaught);
    return (): void => {
      run.end();
      if (attemptRef.current === run) {
        attemptRef.current = null;
      }
    };
  }, [client, key, latestRef, name, ready, report, sinks]);
  return attemptRef;
}

/** The open view, whether the engine refused to open it, and how to open it again. */
interface Windowed {
  readonly handle: ViewHandle | null;
  readonly refused: boolean;
  readonly attemptRef: RefObject<ViewAttempt | null>;
  readonly latestRef: RefObject<Opening | null>;
}

/** Updates the open view's layout in place, and asks for its window and its chart's, when they change. A view the
 * engine refused to open opens again with a changed layout, since the engine refuses every change of it. */
function useWindows(
  { handle, refused, attemptRef, latestRef }: Windowed,
  opening: Opening | null,
): void {
  const layoutJson = opening?.layoutJson ?? null;
  const rows = opening?.viewport !== null;
  const { firstRow, rowCount, firstColumn, columnCount } = opening?.viewport ?? defaultViewport;
  const { width = 0, height = 0, x, y } = opening?.chartWindow ?? {};
  const [xFrom, xTo] = x ?? [];
  const [yFrom, yTo] = y ?? [];
  useEffect(() => {
    const attempt = attemptRef.current;
    const latest = latestRef.current;
    if (refused && attempt !== null && latest !== null && attempt.layoutJson !== layoutJson) {
      attempt.reopen(latest);
    } else if (
      !refused &&
      handle !== null &&
      layoutJson !== null &&
      handle.layoutJson !== layoutJson
    ) {
      /* A view without rows is answered with its chart; any other with the window last asked for, answered or not,
       * so that an update at rest is in flight until its answer comes, and those after it wait. */
      handle.update(layoutJson, rows ? (): Viewport | null => handle.latestViewport() : null);
    }
  }, [attemptRef, handle, latestRef, layoutJson, refused, rows]);
  useEffect(() => {
    if (rows) {
      handle?.setViewport({ columnCount, firstColumn, firstRow, rowCount });
    }
  }, [handle, columnCount, firstColumn, firstRow, rowCount, rows]);
  useEffect(() => {
    if (handle !== null && width > 0 && height > 0) {
      handle.setChartWindow({
        height,
        width,
        ...(xFrom === undefined || xTo === undefined ? {} : { x: [xFrom, xTo] }),
        ...(yFrom === undefined || yTo === undefined ? {} : { y: [yFrom, yTo] }),
      });
    }
  }, [handle, height, width, xFrom, xTo, yFrom, yTo]);
}

/** A layout checked for `dataset`, and its JSON when it is valid. */
interface Checked {
  readonly checked: ReturnType<typeof checkLayout>;
  readonly layoutJson: string | null;
}

function checkedFor(layout: LayoutInput, dataset: string): Checked {
  const checked = checkLayout({ ...layout, dataset });
  return { checked, layoutJson: checked.ok ? JSON.stringify(checked.layout) : null };
}

/** What a valid layout's view opens with, or null for a layout that is not valid. */
function openingOf({ layoutJson }: Checked, options: ViewOptions): Opening | null {
  if (layoutJson === null) {
    return null;
  }
  return {
    chartWindow: options.chartWindow ?? null,
    layoutJson,
    viewport: options.viewport === undefined ? defaultViewport : options.viewport,
    whole: options.whole ?? false,
  };
}

/** Hands each chart reduction to the newest `onChart`, if the view has one; one function for the hook's life, so it
 * never reopens the view. */
function useChartSink(onChart: ViewOptions["onChart"]): ChartSink {
  const onChartRef = useLatest(onChart);
  return (chart: ChartFrameData, handle: ViewHandle): boolean => {
    const newest = onChartRef.current;
    if (newest === undefined) {
      return false;
    }
    newest(chart, handle);
    return true;
  };
}

/** Hands each frame to the newest `onFrame`, if the view has one; one function for the hook's life, so it never
 * reopens the view. */
function useFrameSink(onFrame: ViewOptions["onFrame"]): FrameSink {
  const onFrameRef = useLatest(onFrame);
  return (frame: FrameData): boolean => {
    const newest = onFrameRef.current;
    newest?.(frame);
    return newest !== undefined;
  };
}

/** What takes the view's reports out of its state, the same object for the hook's life. */
function useSinks(options: ViewOptions): Sinks {
  const chart = useChartSink(options.onChart);
  const frame = useFrameSink(options.onFrame);
  return { chart, frame };
}

/** Whether the engine refused to open the view: it failed before any `opened` came. */
function refusedOpen(current: Opened | null): boolean {
  return (
    current !== null &&
    current.handle !== null &&
    current.state.status === "failed" &&
    current.state.opened === null
  );
}

/** Whether a view of the dataset can open: once it is loading, since a view waits for its load. */
function canOpen(dataset: Dataset): boolean {
  return dataset.status === "loading" || dataset.status === "loaded";
}

/** Opens the view, keeps it up to date with `opening`, and returns what it reported, if it can open and is open on the
 * dataset and engine `key` names: a view that could not, as while its layout was not valid, was closed. */
function useOpenView(
  target: Omit<Target, "latestRef" | "sinks">,
  opening: Opening | null,
  options: ViewOptions,
): Opened | null {
  const [opened, setOpened] = useState<Opened | null>(null);
  const latestRef = useLatest(opening);
  const attemptRef = useOpen({ ...target, latestRef, sinks: useSinks(options) }, setOpened);
  const current = target.ready && opened?.key === target.key ? opened : null;
  const handle = current?.handle ?? null;
  useWindows({ attemptRef, handle, latestRef, refused: refusedOpen(current) }, opening);
  return current;
}

/** Checked and written as JSON once per `(layout, datasetName)` pair: `"use memo"` tells the React Compiler to
 * memoize this boundary strictly on `(layout, datasetName)` even though it calls no other hook. */
function useCheckedLayout(layout: LayoutInput, datasetName: string): Checked {
  "use memo";
  return checkedFor(layout, datasetName);
}

/**
 * Opens a view of `dataset`, which `useDataset` loads, as `layout` describes it, and reports what the engine sends:
 * its frames, its chart's reduction, its table's status, and why it failed. The layout's dataset is `dataset`'s.
 *
 * The view opens while its dataset loads, and waits for it. A changed layout updates the open view in place, and a
 * changed viewport or chart window asks for that window, without reopening. When the engine restarts, the view fails
 * with the reason, and opens again once the dataset has loaded again. With `onChart`, the chart's reductions go to it
 * rather than into the state, and with `onFrame`, the frames do, so a scroll that asks `handle` for rows renders
 * nothing.
 */
function useView<TRow extends AnyRow = AnyRow>(
  dataset: Dataset<TRow>,
  layout: LayoutFor<TRow>,
  options?: ViewOptions,
): View;
function useView(dataset: Dataset, layout: LayoutInput, options: ViewOptions = {}): View {
  const client = useParallaxClient();
  const valid = useCheckedLayout(layout, dataset.name);
  const { checked } = valid;
  const opening = openingOf(valid, options);
  const key = `${String(dataset.engine)}:${dataset.name}`;
  const ready = opening !== null && canOpen(dataset);
  const current = useOpenView({ client, key, name: dataset.name, ready }, opening, options);
  return {
    ...viewStateOf(dataset, checked, current?.state ?? null),
    handle: current?.handle ?? null,
    layout: checked.ok ? checked.layout : null,
  };
}

/** Calls the newest `onError` with the error a component of a view shows each time it changes, and never for one that
 * has shown none: the reason in place of its data, or for a change the engine refused, and null once it clears. */
function useErrorReport(
  error: string | null,
  onError: ((error: string | null) => void) | undefined,
): void {
  const onErrorRef = useLatest(onError);
  const reportedRef = useRef<string | null>(null);
  useEffect(() => {
    if (reportedRef.current !== error) {
      reportedRef.current = error;
      onErrorRef.current?.(error);
    }
  }, [error, onErrorRef]);
}

export { useErrorReport, useView };
export type { View, ViewOptions };
