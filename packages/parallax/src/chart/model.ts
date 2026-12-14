/* The draw model of a chart: what to paint and where, worked out from the data without touching a canvas, so that
 * tests can check it. Line, area, scatter (as dots or a density) and histogram charts draw the engine's reduction;
 * bar charts, heatmaps, pies and waterfalls draw the layout's grouped view. */

import type { ChartFrameData } from "#frame/chart-data.ts";
import { groupedKinds } from "#layout/chart.ts";

import { unreadProblem } from "./group-limits.ts";
import { barModel } from "./model-bars.ts";
import { densityModel, histogramModel } from "./model-bins.ts";
import { heatmapModel } from "./model-heatmap.ts";
import { pieModel } from "./model-pie.ts";
import { pointsModel } from "./model-points.ts";
import { lineModel } from "./model-series.ts";
import { emptyModel } from "./model-shared.ts";
import type { ChartModel, ModelInput } from "./model-types.ts";
import { waterfallModel } from "./model-waterfall.ts";

/** The smallest plot worth drawing, each way, in pixels. */
const smallest = 40;

/** The model of a bar chart, heatmap, pie or waterfall, which draws the layout's grouped view. */
function groupedModel(input: ModelInput): ChartModel {
  if (input.categories === null) {
    return emptyModel(input, "Loading…");
  }
  const unread = unreadProblem(input.chart.kind, input.categories.unread);
  if (unread !== null) {
    return emptyModel(input, unread);
  }
  if (input.chart.kind === "heatmap") {
    return heatmapModel(input, input.categories);
  }
  if (input.chart.kind === "waterfall") {
    return waterfallModel(input, input.categories);
  }
  return input.chart.kind === "pie"
    ? pieModel(input, input.categories)
    : barModel(input, input.categories);
}

/** The model of a chart the engine reduced to `frame`. */
function frameModel(input: ModelInput, frame: ChartFrameData): ChartModel {
  const { content } = frame;
  switch (content.kind) {
    case "series": {
      return lineModel(input, frame, content);
    }
    case "histogram": {
      return histogramModel(input, frame, content);
    }
    case "points": {
      return pointsModel(input, frame, content);
    }
    case "density": {
      return densityModel(input, frame, content);
    }
    default: {
      return content satisfies never;
    }
  }
}

/** The model of a chart the engine reduced, from its latest frame. */
function reducedModel(input: ModelInput): ChartModel {
  const { frame } = input;
  return frame === null ? emptyModel(input, "Loading…") : frameModel(input, frame);
}

/** The input with the up and down colours swapped when a rise is a loss, as a rising yield is to a long position. */
function withRising(input: ModelInput): ModelInput {
  if (input.chart.rising !== "loss") {
    return input;
  }
  const { up, down } = input.colors;
  return { ...input, colors: { ...input.colors, down: up, up: down } };
}

/** Builds the draw model for a chart's latest data. */
function chartModel(given: ModelInput): ChartModel {
  const input = withRising(given);
  if (input.width < smallest || input.height < smallest) {
    return emptyModel(input, "");
  }
  const { kind } = input.chart;
  return groupedKinds.has(kind) ? groupedModel(input) : reducedModel(input);
}

/** The bottom of the plot, where the x axis runs. */
function plotBottom(model: ChartModel): number {
  return model.plot.y + model.plot.height;
}

export { chartModel, plotBottom };
