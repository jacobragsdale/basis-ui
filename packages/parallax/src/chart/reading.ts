/* What the crosshair or the pointer reads, and where its tooltip goes. */

import type { ChartFrameData } from "#frame/chart-data.ts";

import { eventRows, readSeries } from "./interaction.ts";
import type { Reading } from "./interaction.ts";
import { markAt } from "./marks-at.ts";
import { plotBottom } from "./model.ts";
import type { ChartModel, Point } from "./model-types.ts";

/** About how wide a tooltip is, to keep it on the plot's right edge. */
const tipWidth = 200;
/** How far a tooltip sits from its crosshair or the pointer. */
const tipGap = 12;
/** How far below the plot's top a tooltip sits. */
const tipDrop = 4;

/** A reading placed on the plot: the crosshair's run and the tooltip's corner, in CSS pixels. */
interface PlacedReading extends Reading {
  readonly top: number;
  readonly height: number;
  readonly left: number;
  readonly tipTop: number;
}

/** What a reading is taken from. */
interface ReadingInput {
  readonly model: ChartModel;
  readonly frame: ChartFrameData | null;
  /** The series hidden from the plot, by their legend labels. */
  readonly hidden: readonly string[];
  /** The pointer over this chart, or null. */
  readonly hover: Point | null;
}

/** What the pointer over the chart reads; events read at the crosshair too, under the series rows. */
function readingOf({ model, frame, hidden, hover }: ReadingInput): Reading | null {
  if (hover === null) {
    return null;
  }
  if (model.x === null) {
    return markAt(model, hover.x, hover.y);
  }
  const x = model.x.invert(hover.x);
  const reading =
    frame?.content.kind === "series"
      ? readSeries(frame, model, { hidden, x })
      : markAt(model, hover.x, hover.y);
  return reading === null || frame === null
    ? reading
    : { ...reading, rows: [...reading.rows, ...eventRows(frame, model, x)] };
}

/** A reading placed beside its crosshair or the pointer, flipped near the plot's right edge. */
function placeReading(reading: Reading, model: ChartModel, hover: Point | null): PlacedReading {
  const anchor = reading.crosshair ?? hover?.x ?? 0;
  const left =
    anchor + tipGap + tipWidth > model.width
      ? Math.max(0, anchor - tipGap - tipWidth)
      : anchor + tipGap;
  return {
    ...reading,
    height: plotBottom(model) - model.plot.y,
    left,
    tipTop: model.plot.y + tipDrop,
    top: model.plot.y,
  };
}

export { placeReading, readingOf };
export type { PlacedReading, ReadingInput };
