/* What a reload repaints: the cells whose values changed, and no others, leaving what painting the whole grid draws,
 * pixel for pixel. */

import "@basis/ui/styles.css";
import "@basis/parallax/styles.css";

import { createRef, useState } from "react";
import type { ReactNode, Ref } from "react";
import { describe, expect, test } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { Grid } from "#grid/grid.tsx";
import type { GridHandle } from "#grid/use-grid-handles.ts";
import type { LayoutInput } from "#layout/layout.ts";
import { ParallaxProvider } from "#react/provider.tsx";
import { useDataset } from "#react/use-dataset.ts";

import { startWorker } from "./data.ts";
import {
  expectPaintedWhole,
  frames,
  rowsArea,
  shownOf,
  wideBytes,
} from "./scroll-copy-helpers.tsx";
import type { Edits, Shown } from "./scroll-copy-helpers.tsx";

const tableRows = 3000;

/** A grid of the wide rows with the first of `loads` made to them, whose reload brings them with the second. */
function Reloaded({
  loads: [first, second],
  layout,
  gridRef,
}: {
  readonly loads: readonly [Edits, Edits];
  readonly layout: LayoutInput;
  readonly gridRef: Ref<GridHandle>;
}): ReactNode {
  const [source] = useState(() => {
    const left = [first, second];
    return () => wideBytes(left.shift());
  });
  const rows = useDataset("rows", source, { primaryKey: "id" });
  return (
    <div>
      <p data-testid="away">Above the grid</p>
      <button type="button" onClick={rows.reload}>
        Reload
      </button>
      <div className="h-96 w-full max-w-3xl">
        <Grid ref={gridRef} dataset={rows} defaultLayout={layout} />
      </div>
    </div>
  );
}

/** Presses the reload's button once the grid is drawn, and waits for its rows; returns the grid and what the reload
 * drew. */
async function reloaded(
  loads: readonly [Edits, Edits],
  {
    layout = {},
    rows = tableRows,
    before = async () => Promise.resolve(),
  }: {
    readonly layout?: LayoutInput;
    readonly rows?: number;
    readonly before?: (shown: Shown) => Promise<void>;
  } = {},
): Promise<{ readonly shown: Shown; readonly paintedPx: number; readonly fullDraws: number }> {
  const ref = createRef<GridHandle>();
  const screen = await render(
    <ParallaxProvider worker={startWorker}>
      <Reloaded loads={loads} layout={layout} gridRef={ref} />
    </ParallaxProvider>,
  );
  const shown = await shownOf(screen, { ref, rows });
  await before(shown);
  const was = shown.stats();
  const reload = screen.getByRole("button", { name: "Reload" }).element();
  (reload instanceof HTMLElement ? reload : expect.unreachable("no button")).click();
  await expect.poll(() => shown.stats().paintedPx).toBeGreaterThan(was.paintedPx);
  await frames();
  const now = shown.stats();
  return {
    fullDraws: now.fullDraws - was.fullDraws,
    paintedPx: now.paintedPx - was.paintedPx,
    shown,
  };
}

/** The columns the tests change, all in view. */
const columns = ["id", "ticker_0", "amount_0", "amount_1"];

describe("a reload repaints", () => {
  test("the cells whose values changed, and no others", async () => {
    const drew = await reloaded([{}, { amount_0: { 2: 7.5 }, amount_1: { 4: -3.25 } }], {
      layout: { columns },
    });
    expect(drew.fullDraws).toBe(0);
    // Two cells of four columns are less than a row.
    expect(drew.paintedPx).toBeLessThanOrEqual(rowsArea(drew.shown, 1));
    await expectPaintedWhole(drew.shown);
  });

  test("a bar whose value moved while its rounded text did not", async () => {
    const drew = await reloaded([{ amount_0: { 1: 20 } }, { amount_0: { 1: 480 } }], {
      layout: {
        cells: { amount_0: { kind: "bar" } },
        columns,
        formats: { amount_0: { abbreviate: "thousands", decimals: 0 } },
      },
    });
    expect(drew.fullDraws).toBe(0);
    expect(drew.paintedPx).toBeLessThanOrEqual(rowsArea(drew.shown, 1));
    await expectPaintedWhole(drew.shown);
  });

  test("every heat fill of a column whose range moved, and no other column", async () => {
    const drew = await reloaded([{}, { amount_1: { 2500: 90_000 } }], {
      layout: { cells: { amount_1: { kind: "heat", scale: "sequential" } }, columns },
    });
    expect(drew.fullDraws).toBe(0);
    expect(drew.paintedPx).toBeLessThan(drew.shown.canvas.width * drew.shown.canvas.height * 0.5);
    await expectPaintedWhole(drew.shown);
  });

  test("a blank cell whose row is a group's now, and one whose row was", async () => {
    // The third row leaves the first group for the second, whose own row moves up onto it.
    const blank = { 0: "", 1: "", 2: "", 3: "", 4: "", 5: "" };
    const drew = await reloaded(
      [
        { book: { 0: "A", 1: "A", 2: "A", 3: "B", 4: "B", 5: "B" }, ticker_0: blank },
        { book: { 0: "A", 1: "A", 2: "B", 3: "B", 4: "B", 5: "B" }, ticker_0: blank },
      ],
      {
        layout: { columns, detail: true, expand_depth: 1, group_by: ["book"] },
        rows: tableRows + 6,
      },
    );
    expect(drew.fullDraws).toBe(0);
    await expectPaintedWhole(drew.shown);
  });

  test("the focused cell's row, whose ring a cell drawn beside it would cut", async () => {
    const drew = await reloaded([{}, { ticker_0: { 1: "Changed" } }], {
      before: async (shown) => {
        const { headerPx, rowPx } = shown.metrics;
        const position = { x: shown.canvas.clientWidth * 0.6, y: headerPx + rowPx * 1.5 };
        await userEvent.click(page.elementLocator(shown.canvas), { position });
        await shown.away();
        await frames();
      },
      layout: { columns },
    });
    expect(drew.fullDraws).toBe(0);
    expect(drew.paintedPx).toBeLessThanOrEqual(rowsArea(drew.shown, 1));
    await expectPaintedWhole(drew.shown);
  });
});
