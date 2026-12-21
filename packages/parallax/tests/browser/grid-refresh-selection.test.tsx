/* A selected range of cells when a reload brings rows in above it: with a row key, the range moves with its rows and
 * stays as tall as it was. */

import "@basis/ui/styles.css";
import "@basis/parallax/styles.css";

import { Int32, Table, tableToIPC, vectorFromArray } from "apache-arrow";
import type { ReactNode } from "react";
import { expect, test } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { Grid } from "#grid/grid.tsx";
import { ParallaxProvider } from "#react/provider.tsx";
import { useDataset } from "#react/use-dataset.ts";

import { startWorker } from "./data.ts";
import { copyFrom, drawn, pressAt } from "./grid-helpers.tsx";

/** Trades numbered from `newest` down to 101. */
function tradesFrom(newest: number): ArrayBuffer {
  const ids = Array.from({ length: newest - 100 }, (_entry, i) => newest - i);
  const table = new Table({ trade: vectorFromArray(ids, new Int32()) });
  return new Uint8Array(tableToIPC(table, "stream")).buffer;
}

function Trades({ loads }: { readonly loads: number[] }): ReactNode {
  const trades = useDataset("trades", () => tradesFrom(loads.shift() ?? 0));
  return (
    <div className="h-96 w-160">
      <Grid dataset={trades} rowKey="trade" />
      <button type="button" onClick={trades.reload}>
        Refresh
      </button>
    </div>
  );
}

/** The middle of a row's cell, in the compact density: 32 px rows under a 36 px header. */
const middle = (row: number): { x: number; y: number } => ({ x: 40, y: 52 + row * 32 });

test.each([
  { from: 1, how: "down", to: 3 },
  { from: 3, how: "up", to: 1 },
])("a range selected $how keeps its rows and its height through a reload", async ({ from, to }) => {
  const screen = await render(
    <ParallaxProvider worker={startWorker}>
      <Trades loads={[110, 112]} />
    </ParallaxProvider>,
  );
  const grid = screen.getByRole("grid");
  await expect.element(grid).toHaveAttribute("aria-rowcount", "10");
  await pressAt(grid, middle(from));
  await userEvent.keyboard("{Shift>}");
  await pressAt(grid, middle(to));
  await userEvent.keyboard("{/Shift}");
  const selected = "109\r\n108\r\n107";
  expect(copyFrom(grid)).toBe(selected);
  await screen.getByRole("button", { name: "Refresh" }).click();
  await expect.element(grid).toHaveAttribute("aria-rowcount", "12");
  await drawn();
  expect(copyFrom(grid)).toBe(selected);
});
