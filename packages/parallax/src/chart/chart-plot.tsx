/* A chart's plot: the canvas, the parts the scene moves over it, and an error banner when something is wrong. */

import { Alert, AlertDescription } from "@basis/ui";
import type { ReactNode } from "react";

import type { ChartScene } from "./scene.ts";

interface ChartPlotProps {
  readonly scene: ChartScene;
  /** What the chart draws, which names its plot for a screen reader. */
  readonly description: string;
  /** The text alternative's element, which describes the plot. */
  readonly wordsId: string;
  readonly problem: string | null;
}

/** The parts the scene moves over the canvas: the brush, the crosshair and the tooltip. */
function Overlays({ scene }: { readonly scene: ChartScene }): ReactNode {
  const { band, crosshair, tip } = scene.parts.mount;
  return (
    <>
      <div
        ref={band}
        hidden
        data-slot="chart-brush"
        className="pointer-events-none absolute border-x border-ring bg-selection"
      />
      <div
        ref={crosshair}
        hidden
        data-slot="chart-crosshair"
        className="pointer-events-none absolute w-px bg-muted-foreground"
      />
      <div
        ref={tip}
        hidden
        role="tooltip"
        data-slot="chart-tip"
        className="pointer-events-none absolute z-10 max-w-xs rounded-md border bg-popover px-2 py-1.5 text-xs whitespace-nowrap text-popover-foreground shadow-md"
      />
    </>
  );
}

/** The plot, which takes the pointer, the wheel and the chart's keys. */
function ChartPlot(props: ChartPlotProps): ReactNode {
  const { scene, problem } = props;
  const { plot, canvas } = scene.parts.mount;
  return (
    <div
      ref={plot}
      role="application"
      aria-roledescription="chart"
      aria-label={props.description}
      aria-describedby={props.wordsId}
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- the plot takes the chart's keys (zoom, pan, escape), so the keyboard must reach it; role="application" has a screen reader pass them through.
      tabIndex={0}
      data-slot="chart-plot"
      className="relative min-h-0 flex-1 cursor-crosshair touch-none outline-none focus-visible:outline-solid focus-visible:outline focus-visible:-outline-offset-(--focus-width) focus-visible:outline-ring data-panning:cursor-grabbing data-pick:cursor-pointer"
    >
      <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 block" />
      <Overlays scene={scene} />
      {problem === null ? null : (
        <div className="absolute inset-x-2 bottom-2 z-20">
          <Alert variant="destructive">
            <AlertDescription>{problem}</AlertDescription>
          </Alert>
        </div>
      )}
    </div>
  );
}

export { ChartPlot };
