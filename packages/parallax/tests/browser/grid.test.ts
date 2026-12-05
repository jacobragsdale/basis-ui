import "@basis/ui/styles.css";
import "@basis/parallax/styles.css";

import { describe, expect, test } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";
import type { Locator } from "vite-plus/test/browser";

import { countedBytes } from "./data.ts";
import { copyFrom, pressAt, renderGrid } from "./grid-helpers.tsx";

/** The middle of the header, and of the first row, in the compact density, the default: a 24 px row under a 30 px
 * header. */
const header = 15;
const firstRow = 42;
const thousandRows = (): ArrayBuffer => countedBytes(1000);

/** Presses `keys`, then waits until the focused cell, `cell`, says `text`. */
function saying(cell: Locator): (keys: string, text: string) => Promise<void> {
  return async (keys, text) => {
    await userEvent.keyboard(keys);
    await expect.element(cell).toHaveTextContent(text);
  };
}

describe("Grid", () => {
  test("shows a flat view's rows and columns, and the status bar says where they come from", async () => {
    const { grid, screen } = await renderGrid();
    await expect.element(grid).toHaveAttribute("aria-colcount", "3");
    await expect.element(grid).toHaveAccessibleName("positions");
    await expect.element(screen.getByText("6 rows")).toBeVisible();
    await expect
      .element(grid)
      .toHaveAccessibleDescription(/^6 rows and 3 columns\. Arrow keys move/u);
  });

  test("sorts by a header's column when it is clicked, ascending, then descending, then not", async () => {
    const { grid, changes } = await renderGrid();
    await pressAt(grid, { x: 40, y: header });
    await expect
      .poll(() => changes.at(-1)?.sort)
      .toStrictEqual([{ column: "desk", descending: false }]);
    await pressAt(grid, { x: 40, y: header });
    await expect
      .poll(() => changes.at(-1)?.sort)
      .toStrictEqual([{ column: "desk", descending: true }]);
    await pressAt(grid, { x: 40, y: header });
    await expect.poll(() => changes.at(-1)?.sort).toStrictEqual([]);
  });

  test("keeps its own changes when the app does not hold its layout", async () => {
    const { grid, screen } = await renderGrid({ controlled: false });
    await pressAt(grid, { x: 40, y: header });
    await pressAt(grid, { x: 40, y: firstRow });
    // Sorted by desk, Credit comes first.
    await expect.element(screen.getByRole("gridcell")).toHaveTextContent("Desk: Credit");
  });

  test("says the focused cell as the grid's active descendant, and the selection's size", async () => {
    const { grid, screen } = await renderGrid();
    await pressAt(grid, { x: 40, y: firstRow });
    await userEvent.keyboard("{ArrowRight}");
    const cell = screen.getByRole("gridcell");
    await expect.element(cell).toHaveTextContent("Fund: Atlas");
    await expect.element(grid).toHaveAttribute("aria-activedescendant", cell.element().id);
    await userEvent.keyboard("{Shift>}{ArrowDown}{ArrowRight}{/Shift}");
    await expect.element(screen.getByText("2 rows by 2 columns selected")).toBeInTheDocument();
  });

  test("says a group's total from the keyboard, as an app's page test reads it", async () => {
    const byDesk = {
      group_by: ["desk"],
      measures: [{ aggregate: "sum" as const, column: "market_value" }],
      titles: { "sum(market_value)": "Market value" },
    };
    // The total's row, then a row for each desk, in order.
    const { grid, screen } = await renderGrid({ layout: byDesk }, "3");
    const says = saying(screen.getByRole("gridcell"));
    grid.element().focus();
    // The first key selects the first cell, the total's group.
    await says("{ArrowDown}", "Total");
    await says("{ArrowRight}", "Market value: 652.75");
    await says("{ArrowDown}", "Market value: 202.25");
    await says("{ArrowLeft}", "Credit");
    await says("{ArrowDown}{ArrowRight}", "Market value: 450.50");
  });

  test("copies a selection as tab-separated text with every digit", async () => {
    const { grid } = await renderGrid();
    await pressAt(grid, { x: 40, y: firstRow });
    await userEvent.keyboard("{Control>}a{/Control}");
    const lines = copyFrom(grid).split("\r\n");
    expect(lines).toHaveLength(6);
    expect(lines[0]).toBe("Rates\tAtlas\t100.5");
  });

  test.each([
    ["Ctrl+A", "{Control>}a{/Control}"],
    ["Ctrl+A with Caps Lock", "{Control>}A{/Control}"],
    ["Ctrl+Shift+A", "{Control>}{Shift>}A{/Shift}{/Control}"],
  ])("selects everything with %s, and stays where it is", async (_name, keys) => {
    const { grid, screen } = await renderGrid({ source: thousandRows }, "1000");
    await pressAt(grid, { x: 40, y: firstRow });
    await userEvent.keyboard(keys);
    await expect.element(screen.getByText("1,000 rows by 1 column selected")).toBeInTheDocument();
    expect(grid.element().scrollTop).toBe(0);
  });
});
