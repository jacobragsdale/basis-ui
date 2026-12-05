// @vitest-environment happy-dom
/* A press on a chart's plot that the drawing editor takes, to measure or to draw, ends when the pointer is lost: on a
 * lost capture or a cancel, which drops what it was dragging, and on a move with no button down, as the pointerup it
 * missed would. */

import { describe, expect, test, vi } from "vite-plus/test";

import { DrawingEditor } from "#chart/drawing-editor.ts";
import type { ChartModel, Point } from "#chart/model-types.ts";
import { ChartPointer } from "#chart/scene-pointer.ts";
import { ChartZoom } from "#chart/zoom.ts";
import type { Measurement } from "#engine/view-types.ts";
import type { ChartFrameData } from "#frame/chart-data.ts";
import type { LayoutDrawing } from "#layout/chart.ts";

import { chartOf, frameOf, measure, modelOf, tenCandles } from "./chart-pointer-inputs.ts";

const chart = chartOf({
  kind: "candlestick",
  ohlc: { close: "c", high: "h", low: "l", open: "o" },
  x: "date",
});
const frame: ChartFrameData = frameOf({ candles: tenCandles, kind: "candles" });
const model = modelOf(chart, { frame, width: 500 });
const extent = (): readonly [number, number] => [0, 9];

/** Where a day and a price are on the plot. */
function point(day: number, price: number): Point {
  return { x: model.x?.map(day) ?? 0, y: model.yAxes[0]?.scale.map(price) ?? 0 };
}

/** A plot over the ten candles with the measuring tool in hand, its editor, and what the engine was asked to measure. */
function measuringPlot(): {
  readonly plot: HTMLElement;
  readonly edit: DrawingEditor;
  readonly asked: unknown[];
} {
  const asked: unknown[] = [];
  const edit = new DrawingEditor({
    changed: vi.fn<() => void>(),
    drawings: (): readonly LayoutDrawing[] => [],
    editable: (): boolean => true,
    frame: (): ChartFrameData => frame,
    hidden: (): readonly string[] => [],
    measure,
    measureChart: async (from, to): Promise<Measurement> => {
      asked.push([from, to]);
      return Promise.reject(new Error("not asked in these tests"));
    },
    model: (): ChartModel => model,
    save: vi.fn<() => void>(),
  });
  const zoom = new ChartZoom({
    ask: vi.fn<() => void>(),
    extent,
    record: vi.fn<() => void>(),
    recorded: (): null => null,
  });
  const plot = document.createElement("div");
  Object.assign(plot, {
    hasPointerCapture: (): boolean => false,
    setPointerCapture: (): undefined => undefined,
  });
  const scene = {
    brush: vi.fn(),
    brushDone: vi.fn(),
    clearBrush: (): boolean => false,
    editor: edit,
    extent,
    hoverAt: vi.fn(),
    model: (): ChartModel => model,
    pick: vi.fn(),
    setPanning: vi.fn(),
    zoom,
  };
  new ChartPointer(scene, plot).attach();
  edit.pick("measure");
  return { asked, edit, plot };
}

/** Sends the plot a pointer event at `at`, with the primary button down or not. */
function send(plot: HTMLElement, type: string, { at, down }: { at: Point; down: boolean }): void {
  const init = { bubbles: true, button: 0, buttons: down ? 1 : 0, clientX: at.x, clientY: at.y };
  plot.dispatchEvent(new PointerEvent(type, init));
}

describe("a measurement being dragged", () => {
  test.each(["lostpointercapture", "pointercancel"])(
    "is dropped on %s, and the pointer's next move drags nothing",
    (type) => {
      const { plot, edit, asked } = measuringPlot();
      send(plot, "pointerdown", { at: point(2, 102), down: true });
      send(plot, "pointermove", { at: point(5, 105), down: true });
      expect(edit.measuring?.state).toBe("dragging");
      send(plot, type, { at: point(5, 105), down: false });
      send(plot, "pointermove", { at: point(7, 107), down: false });
      expect([edit.measuring, asked]).toStrictEqual([null, []]);
    },
  );

  test("ends on a move with no button down, as its missed pointerup would", () => {
    const { plot, edit, asked } = measuringPlot();
    send(plot, "pointerdown", { at: point(2, 102), down: true });
    send(plot, "pointermove", { at: point(6, 106), down: true });
    send(plot, "pointermove", { at: point(8, 108), down: false });
    expect(edit.measuring?.state).not.toBe("dragging");
    expect(asked).toStrictEqual([[2, 6]]);
  });
});
