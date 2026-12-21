/* Painting a chart's axes: hairline gridlines, value labels down the sides, category labels, and the x axis's labels
 * and baseline. */

import { hairline } from "#canvas/device-pixels.ts";

import { plotBottom } from "./model.ts";
import type { AxisTick, ChartModel, Rect, ValueAxis } from "./model-types.ts";
import { strokeLine, style } from "./paint-canvas.ts";
import type { Painting } from "./paint-canvas.ts";
import { fitTexts } from "./text.ts";

/** How far labels sit from what they label, in pixels. */
const labelGap = 6;
/** How far a gutter's labels may reach before they are cut, from the plot's left edge. */
const gutterRoom = 8;
/** A turned label's angle: an eighth of a turn, down to the left, which is a quarter of half a turn. */
const quarters = 4;
const turned = -Math.PI / quarters;
/** A label near the canvas's edge is cut, or moved in, so that it stays this far from it. */
const edgeRoom = 2;

/** Vertical gridlines, where values run across: one CSS pixel wide, on whole device pixels. */
function vertical(
  { ctx, ratio }: Painting,
  x: number,
  [from, to]: readonly [number, number],
): void {
  const { at, width } = hairline(x, ratio);
  ctx.lineWidth = width;
  strokeLine(ctx, [at, from], [at, to]);
}

/** A horizontal line, such as a gridline, a separator or the baseline: one CSS pixel thick, on whole device pixels. */
function horizontal(
  { ctx, ratio }: Painting,
  y: number,
  [from, to]: readonly [number, number],
): void {
  const { at, width } = hairline(y, ratio);
  ctx.lineWidth = width;
  strokeLine(ctx, [from, at], [to, at]);
}

/** Turned labels, each hanging down and to the left from its tick, cut to the model's room, or shorter near the
 * canvas's left edge. */
function turnedLabels({ ctx }: Painting, model: ChartModel, top: number): void {
  const ticks = model.xTicks.filter((tick) => tick.rotated);
  const texts = fitTexts(
    ticks.map((tick) => tick.label),
    ticks.map((tick) => Math.min(model.xLabelRoom ?? 0, (tick.px - edgeRoom) * Math.SQRT2)),
    (text) => ctx.measureText(text).width,
  );
  for (const [i, tick] of ticks.entries()) {
    ctx.save();
    ctx.translate(tick.px, top);
    ctx.rotate(turned);
    style(ctx, { textAlign: "right", textBaseline: "middle" });
    ctx.fillText(texts[i] ?? "", 0, 0);
    ctx.restore();
  }
}

/**
 * A level label on its lines, centred on its tick, or moved in from the canvas's edge, as a tenor axis's 30Y at the
 * plot's end is; skipped if it would touch the one before. Returns where its right edge now is, or `lastRight` when it
 * is skipped.
 */
function levelLabel(
  painting: Painting,
  tick: AxisTick,
  at: { readonly top: number; readonly lastRight: number; readonly width: number },
): number {
  const { ctx, theme } = painting;
  const lines = tick.lines ?? [tick.label];
  const halfWidth = Math.max(...lines.map((line) => ctx.measureText(line).width)) / 2;
  const inset = halfWidth + edgeRoom;
  const centre = Math.max(inset, Math.min(tick.px, at.width - inset));
  if (centre - halfWidth < at.lastRight + labelGap) {
    return at.lastRight;
  }
  for (const [i, line] of lines.entries()) {
    ctx.fillText(line, centre, at.top + i * theme.lineHeightSmall);
  }
  return centre + halfWidth;
}

/**
 * X-axis labels: centred on their ticks, skipping any that would touch the one before; broken onto lines under one
 * another; or turned 45° to hang down and to the left from their ticks, cut to the model's room.
 */
function xLabels(painting: Painting, model: ChartModel): void {
  const { ctx } = painting;
  const top = plotBottom(model) + labelGap;
  style(ctx, { textAlign: "center", textBaseline: "top" });
  let lastRight = Number.NEGATIVE_INFINITY;
  for (const tick of model.xTicks.filter(({ rotated }) => rotated !== true)) {
    lastRight = levelLabel(painting, tick, { lastRight, top, width: model.width });
  }
  turnedLabels(painting, model, top);
}

/** A value axis's labels, beside the plot on its side. */
function labels({ ctx }: Painting, axis: ValueAxis, plot: Rect): void {
  ctx.textAlign = axis.side === "left" ? "right" : "left";
  const x = axis.side === "left" ? plot.x - labelGap : plot.x + plot.width + labelGap;
  for (const tick of axis.ticks) {
    ctx.fillText(tick.label, x, tick.px);
  }
}

/** Gridlines: they follow the left axis only, or the values across, as hairlines, recessive. */
function gridlines(painting: Painting, model: ChartModel): void {
  const { plot } = model;
  for (const tick of model.yAxes.find((axis) => axis.side === "left")?.ticks ?? []) {
    horizontal(painting, tick.px, [plot.x, plot.x + plot.width]);
  }
  for (const x of model.verticalGrid ?? []) {
    vertical(painting, x, [plot.y, plot.y + plot.height]);
  }
}

/** Category labels down the left side: a label wider than its gutter is cut at its end, so that it still reads from its start. */
function sideLabels({ ctx }: Painting, model: ChartModel): void {
  const { plot } = model;
  const texts = fitTexts(
    model.yLabels.map(({ label }) => label),
    model.yLabels.map(() => plot.x - gutterRoom),
    (text) => ctx.measureText(text).width,
  );
  ctx.textAlign = "right";
  for (const [i, { px }] of model.yLabels.entries()) {
    ctx.fillText(texts[i] ?? "", plot.x - labelGap, px);
  }
}

/** The value axes' labels and the category labels down the side. */
function valueLabels(painting: Painting, model: ChartModel): void {
  painting.ctx.textBaseline = "middle";
  for (const axis of model.yAxes) {
    labels(painting, axis, model.plot);
  }
  sideLabels(painting, model);
}

/** Every axis of a chart, its panes' included, and the x axis's baseline. */
function paintAxes(painting: Painting, model: ChartModel): void {
  const { ctx, theme } = painting;
  const { plot } = model;
  style(ctx, {
    font: theme.smallFont,
    fillStyle: theme.muted,
    strokeStyle: theme.gridline,
    lineWidth: 1,
  });
  gridlines(painting, model);
  valueLabels(painting, model);
  style(ctx, { fillStyle: theme.muted, strokeStyle: theme.borderColor, textAlign: "center" });
  xLabels(painting, model);
  horizontal(painting, plotBottom(model), [plot.x, plot.x + plot.width]);
}

export { paintAxes };
