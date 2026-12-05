/* The cost of a pass: moving along the header repaints the header alone, and what it leaves is what painting the
 * whole grid draws, pixel for pixel. */

import "@basis/ui/styles.css";
import "@basis/parallax/styles.css";

import { expect, test } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";

import { expectPaintedWhole, frames, rowsArea, showGrid } from "./scroll-copy-helpers.tsx";
import type { Shown } from "./scroll-copy-helpers.tsx";

/** Moves the pointer along the header, over each of `xs`, drawing after each move. */
async function alongHeader(shown: Shown, xs: readonly number[]): Promise<void> {
  const canvas = page.elementLocator(shown.canvas);
  const y = shown.metrics.headerPx / 2;
  for (const x of xs) {
    // oxlint-disable-next-line eslint/no-await-in-loop -- each move is drawn before the next.
    await userEvent.hover(canvas, { position: { x, y } });
    // oxlint-disable-next-line eslint/no-await-in-loop -- as above.
    await frames();
  }
}

test("moving along the header repaints the header alone, as painting the whole grid would draw it", async () => {
  const shown = await showGrid();
  const before = shown.stats();
  await alongHeader(shown, [60, 160, 260]);
  const after = shown.stats();
  const header = shown.canvas.width * shown.metrics.headerPx * globalThis.devicePixelRatio;
  expect(after.fullDraws - before.fullDraws).toBe(0);
  expect(after.paintedPx - before.paintedPx).toBeGreaterThan(0);
  expect(after.paintedPx - before.paintedPx).toBeLessThanOrEqual(3 * header);
  await expectPaintedWhole(shown);
});

/** The rows of the selection a Shift+Down extends. */
const selectedRows = 30;
/** Tall enough to show more rows than the selection, so that extending it scrolls nothing. */
const tall = { grid: { height: "auto", maxHeight: 1200 } } satisfies Parameters<typeof showGrid>[0];
/** Grouped by book, each group's rows below its own, with the group column the selection can reach. */
const byBook = {
  grid: { height: "auto", maxHeight: 1200 },
  layout: { detail: true, expand_depth: 1, group_by: ["book"] },
  rows: 3004,
} satisfies Parameters<typeof showGrid>[0];

/** The rows the canvas shows whole, below its header. */
function rowsShown({ canvas, metrics }: Shown): number {
  return Math.floor((canvas.clientHeight - metrics.headerPx) / metrics.rowPx);
}

/** Presses the first row's cell `x` CSS pixels across, then moves the pointer off the grid, so no row is highlighted. */
async function pressFirstRow(shown: Shown, x: number): Promise<void> {
  const position = { x, y: shown.metrics.headerPx + shown.metrics.rowPx / 2 };
  await userEvent.click(page.elementLocator(shown.canvas), { position });
  await shown.away();
  await frames();
}

/** Presses `keys` and waits until the grid has drawn what they changed; returns what it drew. */
async function pressed(
  shown: Shown,
  keys: string,
): Promise<{ readonly paintedPx: number; readonly fullDraws: number; readonly copies: number }> {
  const before = shown.stats();
  await userEvent.keyboard(keys);
  await expect.poll(() => shown.stats().paintedPx).toBeGreaterThan(before.paintedPx);
  await frames();
  const after = shown.stats();
  return {
    copies: after.copies - before.copies,
    fullDraws: after.fullDraws - before.fullDraws,
    paintedPx: after.paintedPx - before.paintedPx,
  };
}

/** Presses each of `steps` in turn, expecting the canvas after each to be what a full redraw paints. */
async function drawnWholeAfter(shown: Shown, steps: readonly string[]): Promise<void> {
  const [keys, ...rest] = steps;
  if (keys === undefined) {
    return;
  }
  await pressed(shown, keys);
  await expectPaintedWhole(shown);
  await drawnWholeAfter(shown, rest);
}

test("extending a selection of 30 rows by one repaints the rows its focus left and entered, not the range", async () => {
  const shown = await showGrid(tall);
  expect(rowsShown(shown)).toBeGreaterThan(selectedRows + 1);
  await pressFirstRow(shown, 120);
  await pressed(shown, `{Shift>}${"{ArrowDown}".repeat(selectedRows - 1)}{/Shift}`);
  await expectPaintedWhole(shown);
  const drew = await pressed(shown, "{Shift>}{ArrowDown}{/Shift}");
  expect(drew.fullDraws).toBe(0);
  expect(drew.copies).toBe(0);
  // The selection's band is 31 rows across the canvas; the rows of the focus before and after are two.
  expect(drew.paintedPx).toBeLessThanOrEqual(rowsArea(shown, 2));
  await expectPaintedWhole(shown);
});

test("a selection extended, shrunk, widened, narrowed, collapsed, made whole and cleared draws what a full redraw paints", async () => {
  const shown = await showGrid(tall);
  await pressFirstRow(shown, 120);
  await drawnWholeAfter(shown, [
    `{Shift>}${"{ArrowDown}".repeat(8)}{/Shift}`,
    "{Shift>}{ArrowUp}{ArrowUp}{ArrowUp}{/Shift}",
    "{Shift>}{ArrowRight}{ArrowRight}{/Shift}",
    "{Shift>}{ArrowLeft}{/Shift}",
    "{ArrowDown}",
    // Everything, with the focus on the last cell, which the view stays above.
    "{Control>}a{/Control}",
    "{Escape}",
  ]);
});

test("a grouped grid's selection over its group column draws what a full redraw paints", async () => {
  const shown = await showGrid(byBook);
  await pressFirstRow(shown, shown.canvas.clientWidth / 2);
  await drawnWholeAfter(shown, [
    `{Shift>}${"{ArrowLeft}".repeat(8)}{ArrowDown}{ArrowDown}{ArrowDown}{/Shift}`,
    "{Shift>}{ArrowRight}{ArrowUp}{/Shift}",
    "{Escape}",
  ]);
});
