/* Names in a grid and a pivot: the page makes a column's name readable as the engine does, a pivot's headers say the
 * names its settings do, and an integer row key shows without separators. None of it reaches the app's layout. */

import "@basis/ui/styles.css";
import "@basis/parallax/styles.css";

import { Int32, Table, Utf8, tableToIPC, vectorFromArray } from "apache-arrow";
import type { ReactNode } from "react";
import { expect, test } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { BrowserEngine } from "#engine/browser-engine.ts";
import type { FrameData } from "#frame/frame.ts";
import { Grid } from "#grid/grid.tsx";
import { readable } from "#grid/names.ts";
import { parseLayout } from "#layout/layout.ts";
import type { Layout, LayoutInput } from "#layout/layout.ts";
import { Pivot } from "#pivot/pivot.tsx";
import { ParallaxProvider } from "#react/provider.tsx";
import { useDataset } from "#react/use-dataset.ts";

import { startWorker } from "./data.ts";
import { pressAt } from "./grid-helpers.tsx";

/** Three trades, their ids past a thousand, with a column named as an API names one. */
function tradesBytes(): ArrayBuffer {
  const table = new Table({
    trade_id: vectorFromArray([100_000, 100_001, 100_002], new Int32()),
    asset_class: vectorFromArray(["Rates", "Rates", "Credit"], new Utf8()),
    market_value_usd: vectorFromArray([1000, 2000, 4000], new Int32()),
  });
  return new Uint8Array(tableToIPC(table, "stream")).buffer;
}

const pivoted: LayoutInput = {
  group_by: ["asset_class"],
  measures: [{ aggregate: "sum", column: "market_value_usd" }],
};

/** The trades in a grid or a pivot, with each layout it hands back. */
function Trades({
  as: View,
  layout,
  changes,
}: {
  readonly as: typeof Grid | typeof Pivot;
  readonly layout: LayoutInput;
  readonly changes?: Layout[];
}): ReactNode {
  const trades = useDataset("trades", tradesBytes);
  const onLayoutChange = (next: Layout): void => {
    changes?.push(next);
  };
  return (
    <div className="h-200 w-240">
      <View
        dataset={trades}
        layout={layout}
        onLayoutChange={onLayoutChange}
        {...(View === Grid ? { rowKey: "trade_id" } : {})}
      />
    </div>
  );
}

test("the page reads a column's name as the engine heads it", async () => {
  const names = [
    "market_value_usd",
    "position_id",
    "daily_pnl_usd",
    "trade_time_utc",
    "spread_bps",
    "yield_pct",
    "price_local",
    "desk",
    "dv01_usd",
    "Traded",
    "Trade date",
    "usd",
    "_ytm__change_",
    "x_constructor",
    "élan_vital",
  ];
  const bytes = tableToIPC(
    new Table(Object.fromEntries(names.map((name) => [name, vectorFromArray([1], new Int32())]))),
    "stream",
  );
  const engine = new BrowserEngine(startWorker);
  await engine.load("names", new Uint8Array(bytes).buffer);
  const { promise, resolve } = Promise.withResolvers<FrameData>();
  const connection = await engine.connectionFor("names");
  const view = connection.open("names", JSON.stringify(parseLayout({ dataset: "names" })), {
    frame: resolve,
  });
  view.setViewport({ columnCount: 100, firstColumn: 0, firstRow: 0, rowCount: 1 });
  const { columns } = await promise;
  expect(columns.map(({ title }) => title)).toStrictEqual(names.map((name) => readable(name)));
  engine.close();
});

test("a grid shows its integer row key without separators, and other integers with them", async () => {
  const screen = await render(
    <ParallaxProvider worker={startWorker}>
      <Trades as={Grid} layout={{}} />
    </ParallaxProvider>,
  );
  const grid = screen.getByRole("grid");
  await expect.element(grid).toHaveAttribute("aria-rowcount", "3");
  await pressAt(grid, { x: 40, y: 52 });
  await expect.element(screen.getByRole("gridcell")).toMatchTextContent(/Trade ID: 100000/u);
  await userEvent.keyboard("{End}");
  await expect
    .element(screen.getByRole("gridcell"))
    .toMatchTextContent(/Market value \(USD\): 1,000/u);
});

test("a pivot's headers and its settings say the same readable names, which its layout does not hold", async () => {
  const changes: Layout[] = [];
  const screen = await render(
    <ParallaxProvider worker={startWorker}>
      <Trades as={Pivot} layout={pivoted} changes={changes} />
    </ParallaxProvider>,
  );
  const grid = screen.getByRole("grid");
  await expect.element(grid).toHaveAttribute("aria-rowcount", "3");
  const settings = screen.getByRole("complementary");
  await expect.element(settings.getByText("Sum of Market value (USD)").first()).toBeVisible();
  await expect.element(settings.getByRole("checkbox", { name: "Asset class" })).toBeChecked();
  await pressAt(grid, { x: 40, y: 52 });
  await userEvent.keyboard("{ArrowRight}");
  await expect
    .element(screen.getByRole("gridcell"))
    .toMatchTextContent(/Sum of Market value \(USD\): /u);
  await settings.getByRole("checkbox", { name: "Trade ID" }).click();
  await expect.poll(() => changes.at(-1)?.measures[0]?.title).toBeNull();
});
