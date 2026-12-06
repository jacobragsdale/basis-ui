/* Painting candles and OHLC bars: a wick from the high to the low, then a body, hollow when the candle rose and filled
 * when it fell, or an OHLC bar's ticks for its open and close. */

import { hairline } from "#canvas/device-pixels.ts";

import { half, style } from "./paint-canvas.ts";
import type { Painting } from "./paint-canvas.ts";
import type { CandleMark, Mark } from "./model-types.ts";

/** An OHLC bar's line width; a candle's wick is a CSS pixel, on whole device pixels. */
const barsWidth = 1.5;

/** An OHLC bar's ticks: the open ticks left, the close ticks right. */
function paintTicks({ ctx }: Painting, mark: CandleMark, x: number): void {
  const tick = Math.max(1, mark.width / 2);
  ctx.moveTo(x - tick, mark.open);
  ctx.lineTo(x, mark.open);
  ctx.moveTo(x, mark.close);
  ctx.lineTo(x + tick, mark.close);
  ctx.stroke();
}

/** A candle's body: hollow on a rising candle, filled on a falling one. */
function paintBody({ ctx, theme }: Painting, mark: CandleMark): void {
  const body = {
    height: Math.max(1, Math.abs(mark.close - mark.open)),
    width: mark.width,
    x: mark.x - mark.width / 2,
    y: Math.min(mark.open, mark.close),
  };
  if (mark.hollow) {
    ctx.fillStyle = theme.background;
    ctx.fillRect(body.x, body.y, body.width, body.height);
    ctx.strokeRect(
      body.x + half,
      body.y + half,
      Math.max(0, body.width - 1),
      Math.max(0, body.height - 1),
    );
  } else {
    ctx.fillRect(body.x, body.y, body.width, body.height);
  }
}

/** A candle's wick, or an OHLC bar's line, from its high to its low, as a new path. */
function wick(ctx: CanvasRenderingContext2D, mark: CandleMark, x: number): void {
  ctx.beginPath();
  ctx.moveTo(x, mark.high);
  ctx.lineTo(x, mark.low);
}

/** Where a wick or an OHLC bar's line goes across, and how wide it strokes: a wick is a hairline on device pixels. */
function wickLine(
  mark: CandleMark,
  ratio: number,
): { readonly at: number; readonly width: number } {
  return mark.bars ? { at: Math.round(mark.x) + half, width: barsWidth } : hairline(mark.x, ratio);
}

function paintCandle(painting: Painting, mark: CandleMark): void {
  const { ctx } = painting;
  const { at: x, width } = wickLine(mark, painting.ratio);
  style(ctx, { fillStyle: mark.color, lineWidth: width, strokeStyle: mark.color });
  wick(ctx, mark, x);
  if (mark.bars) {
    paintTicks(painting, mark, x);
    return;
  }
  ctx.stroke();
  paintBody(painting, mark);
}

/** The wicks of `candles` by colour and width, each with where it goes across. */
function wickGroups(
  candles: readonly CandleMark[],
  ratio: number,
): Iterable<{ readonly color: string; readonly width: number; readonly wicks: readonly Wick[] }> {
  const groups = new Map<string, { color: string; width: number; wicks: Wick[] }>();
  for (const mark of candles) {
    const { at, width } = wickLine(mark, ratio);
    const key = `${mark.color} ${String(width)}`;
    const group = groups.get(key) ?? { color: mark.color, wicks: [], width };
    groups.set(key, group);
    group.wicks.push({ at, mark });
  }
  return groups.values();
}

interface Wick {
  readonly at: number;
  readonly mark: CandleMark;
}

/** The wicks of `candles`, one path for each colour and width, stroked once each rather than once a candle. */
function paintWicks({ ctx, ratio }: Painting, candles: readonly CandleMark[]): void {
  for (const { color, width, wicks } of wickGroups(candles, ratio)) {
    style(ctx, { lineWidth: width, strokeStyle: color });
    ctx.beginPath();
    for (const { at, mark } of wicks) {
      ctx.moveTo(at, mark.high);
      ctx.lineTo(at, mark.low);
    }
    ctx.stroke();
  }
}

/** The device pixels across that a candle's body and its wick touch, from the first to past the last. */
function pixelsOf(mark: CandleMark, ratio: number): { readonly body: Span; readonly wick: Span } {
  const { at, width } = wickLine(mark, ratio);
  return {
    body: [
      Math.floor((mark.x - mark.width / 2) * ratio),
      Math.ceil((mark.x + mark.width / 2) * ratio),
    ],
    wick: [Math.floor((at - width / 2) * ratio), Math.ceil((at + width / 2) * ratio)],
  };
}

type Span = readonly [number, number];

function before([, end]: Span, [start]: Span): boolean {
  return end <= start;
}

/** Whether `candles` run left to right with no candle's body touching a pixel of its neighbours' wicks, so that painting
 * every wick before every body cannot change a pixel; bodies keep their order. Candles closer than that are painted one
 * by one. */
function apart(candles: readonly CandleMark[], ratio: number): boolean {
  const spans = candles.map((mark) => pixelsOf(mark, ratio));
  return spans.every((span, i) => {
    const next = spans[i + 1];
    return (
      next === undefined ||
      (before(span.body, next.wick) && before(span.wick, next.body) && before(span.wick, next.wick))
    );
  });
}

/** Paints a run of candles: every wick, then every body. Where the candles stand apart, no body meets another candle's
 * wick, and the pixels are those of painting each candle whole in turn; a software canvas then strokes one path for each
 * colour rather than one for each candle. OHLC bars, and candles too close for that, are painted one by one. */
function paintCandles(painting: Painting, candles: readonly CandleMark[]): void {
  if (candles.some((mark) => mark.bars) || !apart(candles, painting.ratio)) {
    for (const mark of candles) {
      paintCandle(painting, mark);
    }
    return;
  }
  paintWicks(painting, candles);
  for (const mark of candles) {
    const { width } = wickLine(mark, painting.ratio);
    style(painting.ctx, { fillStyle: mark.color, lineWidth: width, strokeStyle: mark.color });
    paintBody(painting, mark);
  }
}

/** The marks in order, each run of candles together, which are painted as one. */
function runsOf(
  marks: readonly Mark[],
): readonly ({ readonly mark: Mark } | { readonly candles: readonly CandleMark[] })[] {
  const runs: ({ readonly mark: Mark } | { readonly candles: CandleMark[] })[] = [];
  for (const mark of marks) {
    const last = runs.at(-1);
    if (mark.kind !== "candle") {
      runs.push({ mark });
    } else if (last !== undefined && "candles" in last) {
      last.candles.push(mark);
    } else {
      runs.push({ candles: [mark] });
    }
  }
  return runs;
}

export { paintCandle, paintCandles, runsOf };
