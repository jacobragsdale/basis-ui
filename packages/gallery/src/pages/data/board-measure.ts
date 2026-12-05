/* What the main thread's budget for Board (main-thread.test.tsx) does around its measurements: it finds the cards and
 * cells it needs before it measures, since a query by role and name over 300 cards is the test runner's work, which
 * would otherwise count as the board's, and then presses a key or crosses a cell. */

import { expect } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";
import type { Locator } from "vite-plus/test/browser";
import type { RenderResult } from "vitest-browser-react";

import { cellName, dragEvent, settlements, ticketName } from "./board-test-data.ts";

/** The element a locator finds, found before a measurement: a query by role and name over 300 cards is the test
 * runner's work, which would otherwise count as the board's. */
function found(locator: Locator): HTMLElement {
  const element = locator.element();
  if (!(element instanceof HTMLElement)) {
    throw new TypeError("The board's cards and cells are HTML elements.");
  }
  return element;
}

/** Ticket 0's card, in Rates' New, and Rates' Booked, Checked and Settling cells, found before a measurement. */
function dragParts(
  screen: RenderResult,
): readonly [HTMLElement, HTMLElement, HTMLElement, HTMLElement] {
  const cell = (id: string): HTMLElement => {
    const name = cellName(
      0,
      settlements.findIndex((column) => column.id === id),
    );
    return found(screen.getByRole("list", { exact: true, name }));
  };
  const card = screen.getByRole("listitem").filter({ hasText: ticketName(0) });
  return [found(card), cell("booked"), cell("checked"), cell("settling")];
}

/** Presses ArrowDown on the board and waits for the focus to reach `card`. */
async function arrowDownTo(card: HTMLElement): Promise<void> {
  await userEvent.keyboard("{ArrowDown}");
  await expect.element(card).toHaveFocus();
}

/** Drags the card in hand from the cell `left` into `entered`, and waits for the board to mark it. */
async function cross(drag: {
  readonly data: DataTransfer;
  readonly left: HTMLElement;
  readonly entered: HTMLElement;
}): Promise<void> {
  const { data, left, entered } = drag;
  dragEvent(left, "dragleave", { data, related: entered });
  dragEvent(entered, "dragover", { data });
  await expect.element(entered).toHaveAttribute("data-drop-target", "");
}

/** How many frames in a row must each take under 50 ms, the threshold of a long animation frame, for the page to be
 * quiet, and how many to wait at most. */
const quietFrames = 5;
const mostFrames = 200;
const longFrame = 50;

/** The time of the next frame. */
async function frameTime(): Promise<number> {
  const { promise, resolve } = Promise.withResolvers<number>();
  requestAnimationFrame(resolve);
  return promise;
}

/** Waits frame by frame from the frame at `last`, with `calm` quiet frames so far and `left` frames to wait at most. */
async function quietAfter(state: {
  readonly last: number;
  readonly calm: number;
  readonly left: number;
}): Promise<void> {
  if (state.calm >= quietFrames || state.left === 0) {
    return;
  }
  const now = await frameTime();
  const calm = now - state.last < longFrame ? state.calm + 1 : 0;
  await quietAfter({ calm, last: now, left: state.left - 1 });
}

/** Waits until the page is quiet: `quietFrames` frames in a row, each under 50 ms. A board's first draw leaves work
 * for the frames after it, which the board's budget leaves out: it measures a key or a drag on a board already drawn,
 * as a user meets one. */
async function quiet(): Promise<void> {
  await quietAfter({ calm: 0, last: await frameTime(), left: mostFrames });
}

export { arrowDownTo, cross, dragParts, found, quiet };
