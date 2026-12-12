import "#styles.css";

import { DataTable } from "@basis/ui";
import type { DataTableProps } from "@basis/ui";
import type { ReactElement } from "react";
import { describe, expect, test } from "vite-plus/test";
import { render } from "vitest-browser-react";

import { positionColumns } from "./columns.tsx";
import { positions } from "./fixtures.ts";
import type { Position } from "./fixtures.ts";

function Positions(
  props: Partial<Extract<DataTableProps<Position>, { serverPages?: undefined }>>,
): ReactElement {
  return (
    <DataTable
      label="Positions"
      columns={positionColumns}
      data={positions}
      getRowId={(row) => row.id}
      rowLabel={(row) => row.cusip}
      {...props}
    />
  );
}

/** `count` positions, each with its own id. */
function manyRows(count: number): readonly Position[] {
  return Array.from({ length: count }, (_unused, index) => index).flatMap((index) => {
    const row = positions[index % positions.length];
    return row === undefined ? [] : [{ ...row, id: `p${String(index)}` }];
  });
}

describe("DataTable's status line", () => {
  test("an unpaged table says how many rows it shows, and how many of them a filter keeps", async () => {
    const screen = await render(<Positions />);
    const status = screen.getByRole("status");
    await expect.element(status).toHaveTextContent("12 rows");
    const line = status.element();
    await screen.getByRole("searchbox", { name: "Filter Positions" }).fill("hedge");
    await expect.element(status).toHaveTextContent("2 of 12 rows");
    expect(status.element()).toBe(line);
    await expect
      .element(screen.getByRole("navigation", { name: "Positions, pages" }))
      .not.toBeInTheDocument();
  });

  test("a paged table's line says the rows of the page, and a sort to a screen reader", async () => {
    const screen = await render(<Positions data={manyRows(120)} />);
    const status = screen.getByRole("status");
    await expect.element(status).toHaveTextContent("Rows 1–50 of 120");
    await screen.getByRole("button", { name: "Next page" }).click();
    await expect.element(status).toHaveTextContent("Rows 51–100 of 120");
    await screen.getByRole("button", { name: "Par", exact: true }).click();
    // A new sort goes back to the first page, and the line names it, though only a screen reader reads that part.
    await expect.element(status).toHaveTextContent("Rows 1–50 of 120, sorted by Par, ascending");
  });
});

/** The scroll padding at the top of `element`, in pixels. */
function scrollPaddingOf(element: Element | null): number {
  return element === null
    ? 0
    : Number(getComputedStyle(element).scrollPaddingTop.replace(/px$/u, ""));
}

describe("DataTable's sticky heading row", () => {
  test.for(["condensed", "default", "relaxed"] as const)(
    "the rows scroll with a padding of the heading row's height, so a focused row is not under it, %s",
    async (density) => {
      const screen = await render(
        <Positions
          data={manyRows(40)}
          pageSize={40}
          selectable
          density={density}
          className="h-80"
        />,
      );
      const heading = screen.getByRole("row").first().element();
      const scroller = heading.closest('[data-slot="table-container"]');
      expect(scrollPaddingOf(scroller)).toBeCloseTo(heading.getBoundingClientRect().height, 0);
      scroller?.scrollBy({ top: 400 });
      await expect.poll(() => scroller?.scrollTop).toBeGreaterThan(300);
      // The first row's checkbox, scrolled out of view above the heading row, comes back below it.
      const checkbox = screen.getByRole("row").nth(1).getByRole("checkbox").element();
      checkbox.focus();
      const row = checkbox.closest("tr")?.getBoundingClientRect().top ?? 0;
      expect(row).toBeGreaterThanOrEqual(heading.getBoundingClientRect().bottom - 1);
    },
  );
});
