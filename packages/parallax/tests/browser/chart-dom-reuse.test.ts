/* What a chart keeps between pointer moves rather than making or reading again: the tooltip's rows, written in place;
 * the plot's box, read again only after the page scrolls, the plot resizes, or the pointer comes back or presses; the
 * zoom preview's copy of the canvas, given back on detach; and the font set on the measuring canvas. */

import { afterEach, describe, expect, onTestFinished, test, vi } from "vite-plus/test";

import { TextMeasurer } from "#chart/measurer.ts";
import { ChartOverlay } from "#chart/overlay.ts";
import { PlotBox } from "#chart/plot-box.ts";
import { linearScale } from "#chart/scale.ts";
import type { ChartModel } from "#chart/model-types.ts";
import type { PlacedReading } from "#chart/reading.ts";
import { ZoomPreview } from "#chart/zoom-preview.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

function div(): HTMLElement {
  const made = document.createElement("div");
  document.body.append(made);
  onTestFinished(() => {
    made.remove();
  });
  return made;
}

/** A reading of `rows` rows, the tooltip at `left`. */
function readingOf(rows: number, left: number): PlacedReading {
  return {
    crosshair: left,
    height: 100,
    left,
    rows: Array.from({ length: rows }, (_row, i) => ({
      color: i % 2 === 0 ? "red" : "blue",
      label: `series ${String(i)}`,
      value: String(left + i),
    })),
    tipTop: 4,
    title: `at ${String(left)}`,
    top: 0,
  };
}

describe("the tooltip", () => {
  test("writes a reading's rows into the rows it made, adding and taking out rows as the count changes", () => {
    const elements = { band: div(), crosshair: div(), measureBand: div(), tip: div() };
    const overlay = new ChartOverlay(elements);
    overlay.reading(readingOf(3, 10));
    const rows = (): HTMLElement[] => [
      ...elements.tip.querySelectorAll<HTMLElement>("[data-slot=chart-tip-row]"),
    ];
    const [first, second, third] = rows();
    const title = elements.tip.querySelector("[data-slot=chart-tip-title]");
    const added = vi.fn<(records: MutationRecord[]) => void>();
    new MutationObserver(added).observe(elements.tip, { childList: true });
    overlay.reading(readingOf(3, 20));
    expect(rows()).toStrictEqual([first, second, third]);
    expect(elements.tip.querySelector("[data-slot=chart-tip-title]")).toBe(title);
    expect(elements.tip.textContent).toBe("at 2020series 021series 122series 2");
    overlay.reading(readingOf(1, 30));
    expect(rows()).toStrictEqual([first]);
    overlay.reading(readingOf(3, 40));
    expect(rows()).toStrictEqual([first, second, third]);
    expect(elements.tip.textContent).toBe("at 4040series 041series 142series 2");
    expect(elements.tip.style.left).toBe("40px");
  });

  test("writes nothing to the page for a reading the same as the last", async () => {
    const elements = { band: div(), crosshair: div(), measureBand: div(), tip: div() };
    const overlay = new ChartOverlay(elements);
    overlay.reading(readingOf(2, 10));
    const records: MutationRecord[] = [];
    const observer = new MutationObserver((changed) => {
      records.push(...changed);
    });
    for (const element of Object.values(elements)) {
      observer.observe(element, {
        attributes: true,
        characterData: true,
        childList: true,
        subtree: true,
      });
    }
    overlay.reading(readingOf(2, 10));
    await Promise.resolve();
    expect([...records, ...observer.takeRecords()]).toStrictEqual([]);
  });
});

describe("the plot's box", () => {
  test("is read once for many moves, and again after a scroll, a press or the pointer coming back", async () => {
    const plot = div();
    const reads = vi.spyOn(plot, "getBoundingClientRect");
    const box = new PlotBox(plot);
    const watching = new AbortController();
    box.watch(watching.signal);
    const move = new MouseEvent("pointermove", { clientX: 30, clientY: 40 });
    for (let i = 0; i < 20; i += 1) {
      box.local(move);
    }
    expect(reads).toHaveBeenCalledTimes(1);
    document.dispatchEvent(new Event("scroll"));
    box.local(move);
    expect(reads).toHaveBeenCalledTimes(2);
    box.forget();
    box.local(move);
    expect(reads).toHaveBeenCalledTimes(3);
    watching.abort();
    document.dispatchEvent(new Event("scroll"));
    box.local(move);
    expect(reads).toHaveBeenCalledTimes(3);
    await Promise.resolve();
  });
});

/** A model with nothing drawn, to fill in. */
const emptyModel: ChartModel = {
  empty: "",
  events: [],
  height: 0,
  indicators: [],
  legend: [],
  marks: [],
  panes: [],
  plot: { height: 0, width: 0, x: 0, y: 0 },
  width: 0,
  x: null,
  xTicks: [],
  yAxes: [],
  yLabels: [],
};

describe("the zoom preview", () => {
  test("copies the canvas once a paint, and gives the copy's memory back on dispose", () => {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [400, 300];
    const drawn = vi.spyOn(CanvasRenderingContext2D.prototype, "drawImage");
    const stills = (): unknown[] => [
      ...new Set(drawn.mock.calls.map(([image]) => image).filter((image) => image !== canvas)),
    ];
    const plot = { height: 260, width: 380, x: 10, y: 10 };
    const model: ChartModel = {
      ...emptyModel,
      empty: null,
      height: 300,
      plot,
      width: 400,
      x: linearScale([0, 10], [plot.x, plot.x + plot.width]),
    };
    const preview = new ZoomPreview();
    preview.painted(model);
    preview.show(canvas, [2, 6], "#fff");
    preview.show(canvas, [3, 7], "#fff");
    const [still] = stills();
    expect(
      still instanceof HTMLCanvasElement ? [stills().length, still.width, still.height] : null,
    ).toStrictEqual([1, 400, 300]);
    preview.dispose();
    expect(still instanceof HTMLCanvasElement ? [still.width, still.height] : null).toStrictEqual([
      0, 0,
    ]);
  });
});

describe("the text measurer", () => {
  test("sets the canvas's font only when it changes, and again once the face has loaded", () => {
    const fonts = vi.spyOn(CanvasRenderingContext2D.prototype, "font", "set");
    const measurer = new TextMeasurer(document);
    for (const text of ["1.25", "2.50", "3.75", "4.00"]) {
      measurer.measure(text, "12px sans-serif");
    }
    expect(fonts).toHaveBeenCalledTimes(1);
    measurer.measure("Title", "bold 14px sans-serif");
    measurer.measure("Other", "bold 14px sans-serif");
    expect(fonts).toHaveBeenCalledTimes(2);
    measurer.fontLoaded(false);
    measurer.measure("Title", "bold 14px sans-serif");
    expect(fonts).toHaveBeenCalledTimes(3);
  });
});
