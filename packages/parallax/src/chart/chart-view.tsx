/* `<Chart>` over a dataset: a view of it opened with `useView`, whose frames the chart's scene paints without a React
 * render, and the chrome React renders around the canvas. */

import { cn } from "cn";
import type { ReactNode } from "react";

import { refreshOf } from "#grid/status.ts";
import type { LayoutFilter, LayoutInput } from "#layout/layout.ts";
import type { AnyRow, ChangedLayout } from "#layout/typed.ts";
import { MaximizeContext, useMaximize } from "#react/maximize.ts";
import { MaximizeBefore, MaximizeButton } from "#react/maximize-parts.tsx";
import type { Dataset } from "#react/use-dataset.ts";
import { useErrorReport } from "#react/use-view.ts";

import { ChartLegend, ChartStatus, CompactLegend } from "./chart-chrome.tsx";
import { ChartPlot } from "./chart-plot.tsx";
import { describeChart } from "./describe.ts";
import type { CategoryData } from "./model-types.ts";
import type { ChartSelection } from "./scene.ts";
import { settingsProblem } from "./settings-problems.ts";
import { groupsProblem } from "./source.ts";
import { useChart } from "./use-chart.ts";
import type { ChartState } from "./use-chart.ts";

/** What every form of `<Chart>` takes besides its data. */
interface ChartOptions<TRow extends AnyRow = AnyRow> {
  /** Called with the layout the chart changed (a series hidden or shown, or a zoom). */
  readonly onLayoutChange?: (layout: ChangedLayout<TRow>) => void;
  /** Takes the reason the chart shows in place of its data whenever it changes, and null once it clears. */
  readonly onError?: (error: string | null) => void;
  /** The filters a Shift-drag brush selects, for linked views; null once the brush is cleared. */
  readonly onBrush?: (filters: readonly LayoutFilter[] | null) => void;
  /** The group whose bar or slice was clicked, or the scatter's dot by its id; null once cleared. */
  readonly onSelect?: (selection: ChartSelection | null) => void;
  /** Whether the status line shows under the chart; on by default. */
  readonly status?: boolean;
  /** The chart's name for a screen reader; by default the chart says what it draws, of what and from where. */
  readonly label?: string;
  /** Whether the chart has a Maximize button, and Alt+Enter; on by default. */
  readonly maximize?: boolean;
  /** Placement classes, such as `flex-1` or `h-80`. */
  readonly className?: string;
}

/** `<Chart>` over a dataset that `useDataset` loads. */
interface ChartViewProps extends ChartOptions {
  /** The dataset to draw, from `useDataset`. */
  readonly dataset: Dataset;
  /** The view and its chart, as a layout: its `chart` section says what to draw. */
  readonly layout: LayoutInput;
  /** Puts the groups of a bar chart, heatmap or pie in another order than the engine's. */
  readonly order?: ((data: CategoryData) => CategoryData) | null;
  /** Where the chart says its data comes from, in its status line and text alternative. */
  readonly source?: string;
  /** What is wrong with the data before any view of it, such as rows the small-data form cannot type. */
  readonly problem?: string | null;
}

function problemOf({ checked, layout, view }: ChartState, given: string | null): string | null {
  if (given !== null) {
    return given;
  }
  if (!checked.ok) {
    return checked.error;
  }
  if (layout === null) {
    return "The layout has no chart section.";
  }
  return groupsProblem(layout) ?? settingsProblem(layout) ?? view.error;
}

function ChartHead({
  chart,
  maximize,
}: {
  readonly chart: ChartState;
  readonly maximize: boolean;
}): ReactNode {
  const { scene, legend, beside, compact } = chart;
  const named = chart.layout?.chart?.kind === "pie" || legend.length > 1;
  const shown = legend.length > 0 && (!compact || named);
  if (!shown) {
    return null;
  }
  return (
    <div
      data-slot="chart-head"
      className={cn(
        "flex flex-wrap items-center gap-x-3 gap-y-1 px-2 pt-1.5",
        beside && "max-w-1/2 shrink-0 flex-col items-stretch overflow-auto py-1.5 pr-3",
        maximize && (beside ? "pt-9" : "pr-9"),
      )}
    >
      {compact ? (
        <CompactLegend entries={legend} />
      ) : (
        <ChartLegend
          entries={legend}
          beside={beside}
          onToggle={(entry) => {
            scene.toggle(entry);
          }}
        />
      )}
    </div>
  );
}

function CornerMaximize(): ReactNode {
  return (
    <div
      data-slot="chart-maximize"
      className="absolute top-1 right-1 z-20 opacity-0 transition-opacity group-hover/chart:opacity-100 group-data-maximized/chart:opacity-100 focus-within:opacity-100"
    >
      <MaximizeButton />
    </div>
  );
}

/** A chart of a view, drawn on a Canvas 2D surface. */
function ChartView(props: ChartViewProps): ReactNode {
  const chart = useChart({ ...props, order: props.order ?? null });
  const { layout, scene } = chart;
  const { root, summary, asOf, words } = scene.parts.mount;
  const source = props.source ?? props.dataset.name;
  const problem = problemOf(chart, props.problem ?? null);
  useErrorReport(problem, props.onError);
  const description =
    props.label ?? (layout === null ? "Chart" : describeChart({ ...layout, dataset: source }));
  const maximizing = useMaximize(() => scene.parts.get("root"), description);
  const maximize = props.maximize ?? true;
  return (
    <MaximizeContext value={maximizing.state}>
      {maximize ? <MaximizeBefore maximizing={maximizing} /> : null}
      <div
        {...chart.attributes}
        {...(maximize ? maximizing.props : {})}
        ref={root}
        data-slot="chart"
        className={cn(
          "group/chart relative flex h-full min-h-30 flex-col bg-card text-xs text-card-foreground",
          "data-maximized:fixed data-maximized:inset-4 data-maximized:z-50 data-maximized:h-auto data-maximized:rounded-xl data-maximized:border data-maximized:p-2 data-maximized:shadow-md",
          props.className,
        )}
      >
        <div className={cn("flex min-h-0 flex-1 flex-col", chart.beside && "flex-row-reverse")}>
          {problem === null ? <ChartHead chart={chart} maximize={maximize} /> : null}
          <ChartPlot
            scene={scene}
            description={description}
            wordsId={chart.wordsId}
            problem={problem}
          />
        </div>
        {(props.status ?? true) ? (
          <ChartStatus
            dataset={source}
            refresh={refreshOf(props.dataset, chart.view.table)}
            summaryRef={summary}
            asOfRef={asOf}
          />
        ) : null}
        <p ref={words} id={chart.wordsId} className="sr-only" />
        {maximize ? <CornerMaximize /> : null}
      </div>
    </MaximizeContext>
  );
}

export { ChartView };
export type { ChartOptions, ChartViewProps };
