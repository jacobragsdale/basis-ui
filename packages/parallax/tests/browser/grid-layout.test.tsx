import "@basis/ui/styles.css";
import "@basis/parallax/styles.css";

import { expect, test } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import type { Layout } from "#layout/layout.ts";
import { ParallaxProvider } from "#react/provider.tsx";

import { startWorker } from "./data.ts";
import { pressAt, renderGrid } from "./grid-helpers.tsx";
import { GridPage } from "./grid-page.tsx";

test("grid-owned edits survive a page filter change and observers receive only editable filters", async () => {
  const changes: Layout[] = [];
  const options = {
    defaultLayout: { column_widths: { desk: 120 } },
    externalFilters: [{ column: "fund", op: "eq" as const, value: "Atlas" }],
    onLayoutChange: (next: Layout): void => {
      changes.push(next);
    },
  };
  const { grid, screen } = await renderGrid({ controlled: false, grid: options }, "3");
  await pressAt(grid, { x: 40, y: 12 });
  await expect.poll(() => changes.at(-1)?.sort[0]?.column).toBe("desk");
  expect(changes.at(-1)?.filters).toEqual([]);
  const input = screen.getByRole("searchbox", { name: "Search the grid" });
  await userEvent.type(input, "Rates{Enter}");
  await expect.element(grid).toHaveAttribute("aria-rowcount", "2");
  await screen.rerender(
    <ParallaxProvider worker={startWorker}>
      <GridPage
        controlled={false}
        grid={{
          ...options,
          defaultLayout: {},
          externalFilters: [{ column: "fund", op: "eq", value: "Boreal" }],
        }}
      />
    </ParallaxProvider>,
  );
  await expect.element(grid).toHaveAttribute("aria-rowcount", "1");
  await expect.element(input).toHaveValue("Rates");
  expect(changes.at(-1)).toMatchObject({
    column_widths: { desk: 120 },
    filters: [],
    search: "Rates",
    sort: [{ column: "desk" }],
  });
});
