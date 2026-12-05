/* What a grid fetches for its status bar's reading and its checked rows, once the grid lets go of the view, or a later
 * choice outdates it: nothing more is fetched, nothing late is taken, and a closed view's failure reaches nobody. */

import { Utf8 } from "apache-arrow";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import { decodeFrame } from "#frame/frame.ts";
import { GridModel } from "#grid/model.ts";
import { Outdating } from "#grid/outdating.ts";
import { SelectionReading } from "#grid/summary.ts";
import { parseLayout } from "#layout/layout.ts";

import { column, frameMessage, text } from "./arrow.ts";
import { decoded, open } from "./channel.ts";

const reported = vi.fn<(error: unknown) => void>();

beforeEach(() => {
  vi.useFakeTimers();
  reported.mockClear();
  vi.stubGlobal("reportError", reported);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const index = { "parallax.index": "0" };
const desks = [
  column({ name: "desk", role: "value", type: new Utf8() }, text(["a", "b"]), index),
  column({ name: "desk#text", role: "text", type: new Utf8() }, text(["a", "b"]), index),
];
const twoRows = decodeFrame(frameMessage(desks, 2));

/** A grid's model showing two rows of desks, with rows 0 to 5 of its one column selected, more than the frame holds. */
function selectingPastFrame(): GridModel {
  const model = new GridModel();
  model.layout = parseLayout({ dataset: "positions" });
  model.frame = { ...twoRows, totalRows: 6 };
  model.interaction.selection = { anchor: { column: 0, row: 0 }, focus: { column: 0, row: 5 } };
  return model;
}

/** Whether the view asked for a one-off window of rows, as a reading's fetch does. */
function fetched(sent: readonly Uint8Array[]): boolean {
  return decoded(sent).some(({ body }) => body.case === "fetchWindow");
}

describe("a selection's reading", () => {
  test("fetches nothing once cancelled before its selection has rested", async () => {
    const { view, sent } = open();
    const reading = new SelectionReading(() => view, vi.fn<() => void>());
    expect(reading.figures(selectingPastFrame())).toStrictEqual([]);
    reading.cancel();
    await vi.advanceTimersByTimeAsync(1000);
    expect(fetched(sent)).toBe(false);
  });

  test("reports no failure of a fetch whose view closed once it was cancelled", async () => {
    const { view, sent } = open();
    const changed = vi.fn<() => void>();
    const reading = new SelectionReading(() => view, changed);
    reading.figures(selectingPastFrame());
    await vi.advanceTimersByTimeAsync(1000);
    expect(fetched(sent)).toBe(true);
    reading.cancel();
    view.close();
    await vi.advanceTimersByTimeAsync(0);
    expect([reported.mock.calls, changed.mock.calls]).toStrictEqual([[], []]);
  });
});

/** A fetch from a view that closed. */
async function failing(): Promise<void> {
  await Promise.resolve();
  throw new Error("The view is closed.");
}

describe("fetches each outdating those before", () => {
  test("take only the newest's result, and hear only its failure", async () => {
    const outdating = new Outdating();
    const first = Promise.withResolvers<null>();
    const second = Promise.withResolvers<null>();
    const taken: string[] = [];
    const work =
      (name: string, done: Promise<null>) =>
      async (current: () => boolean): Promise<void> => {
        await done;
        if (current()) {
          taken.push(name);
        }
      };
    outdating.run(work("first", first.promise), () => true);
    outdating.run(work("second", second.promise), () => true);
    first.resolve(null);
    second.reject(new Error("The view is closed."));
    await vi.advanceTimersByTimeAsync(0);
    expect(taken).toStrictEqual([]);
    expect(reported).toHaveBeenCalledTimes(1);
  });

  test("drop a fetch once cancelled, or once what it needs no longer holds, failure and all", async () => {
    const outdating = new Outdating();
    let alive = true;
    outdating.run(failing, () => alive);
    alive = false;
    outdating.run(failing, () => true);
    outdating.cancel();
    await vi.advanceTimersByTimeAsync(0);
    expect(reported).not.toHaveBeenCalled();
  });
});
