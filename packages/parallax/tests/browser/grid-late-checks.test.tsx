/* A choice of every row whose keys are still on their way from the engine when the user unchecks or checks one: the
 * keys arrive late, and the later choice stands. */

import "@basis/ui/styles.css";
import "@basis/parallax/styles.css";

import { useState } from "react";
import type { ReactNode } from "react";
import { expect, test } from "vite-plus/test";
import { render } from "vitest-browser-react";

import { Grid } from "#grid/grid.tsx";
import { ParallaxProvider } from "#react/provider.tsx";
import { useDataset } from "#react/use-dataset.ts";

import { rest } from "./chart-reads.ts";
import { positionsBytes } from "./data.ts";
import { gatedWorker } from "./gated-worker.ts";
import { pressAt } from "./grid-helpers.tsx";

/** The middle of the checkbox column, of the header, and of the second row. */
const header = { x: 16, y: 18 };
const second = { x: 16, y: 84 };

/** A grid of the positions that hands `picks` the keys of each choice, which the page gives back when it `holds`
 * them. */
function Page({
  holds,
  picks,
}: {
  readonly holds: boolean;
  readonly picks: (readonly string[])[];
}): ReactNode {
  const positions = useDataset("positions", positionsBytes);
  const [selected, setSelected] = useState<readonly string[]>([]);
  return (
    <div className="h-96 w-160">
      <Grid
        dataset={positions}
        rowKey="market_value"
        selectable
        {...(holds ? { selected } : {})}
        onSelectionChange={(keys) => {
          picks.push(keys);
          setSelected(keys);
        }}
      />
    </div>
  );
}

test.each([
  ["the grid holds, less the row unchecked since", false, ["100.5", "-50", "400", "1.75", "0.25"]],
  ["the page holds, as the one row checked since", true, ["200.25"]],
])("a late fetch of every row's keys leaves the choice %s", async (_name, holds, left) => {
  const gate = gatedWorker();
  const picks: (readonly string[])[] = [];
  const screen = await render(
    <ParallaxProvider worker={gate.start}>
      <Page holds={holds} picks={picks} />
    </ParallaxProvider>,
  );
  const grid = screen.getByRole("grid");
  await expect.element(grid).toHaveAttribute("aria-rowcount", "6");
  await rest(100);
  gate.close();
  await pressAt(grid, header);
  await expect.poll(() => gate.sent("fetchWindow")).toHaveLength(1);
  await pressAt(grid, second);
  gate.open();
  await expect.poll(() => picks).toStrictEqual([left]);
  await rest(200);
  expect(picks).toStrictEqual([left]);
  await expect.element(screen.getByText(`${String(left.length)} selected`)).toBeVisible();
});
