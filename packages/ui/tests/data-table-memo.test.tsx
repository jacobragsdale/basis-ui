// @vitest-environment happy-dom
/* DataTable sorts its rows again only when the sort, the rows or the columns change: a render for anything else, a
 * parent's, a checkbox's or a page's, keeps TanStack's sorted rows, since the sort, the hidden columns and the columns'
 * definitions it is given keep their identity. Before, each render handed TanStack a new sort and it sorted every row
 * again: at the row cap, 2,000 rows on every key and click. */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import { DataTable } from "#index.ts";
import type { DataTableColumn } from "#index.ts";

const compared = vi.hoisted(() => ({ count: 0 }));

vi.mock(import("#components/data-table-columns.ts"), async (importOriginal) => {
  const original = await importOriginal();
  return {
    ...original,
    compareCells: (...args: Parameters<typeof original.compareCells>): number => {
      compared.count += 1;
      return original.compareCells(...args);
    },
  };
});

interface Trade {
  readonly id: string;
  readonly cusip: string;
  readonly price: number;
}

const trades: readonly Trade[] = Array.from({ length: 120 }, (_unused, index) => ({
  cusip: `CUSIP${String(index).padStart(4, "0")}`,
  id: `t${String(index)}`,
  price: (index * 37) % 101,
}));

const columns: readonly DataTableColumn<Trade, "cusip" | "price">[] = [
  { header: "CUSIP", id: "cusip", value: (row) => row.cusip },
  { header: "Price", id: "price", value: (row) => row.price, variant: "numeric" },
];

const byPrice = [{ desc: true, id: "price" }] as const;

function rowId(row: Trade): string {
  return row.id;
}

function Trades({ label }: { readonly label: string }): ReactElement {
  return (
    <DataTable
      label={label}
      columns={columns}
      data={trades}
      getRowId={rowId}
      defaultSorting={byPrice}
      selectable
    />
  );
}

beforeEach(() => {
  compared.count = 0;
});

afterEach(() => {
  cleanup();
});

describe("DataTable under a sort", () => {
  test("sorts once, and not again for a render that changes no sort, row or column", () => {
    const shown = render(<Trades label="Trades" />);
    expect(compared.count).toBeGreaterThan(0);
    compared.count = 0;
    shown.rerender(<Trades label="Trades today" />);
    expect(compared.count).toBe(0);
  });

  test("does not sort again when a row's checkbox is ticked", () => {
    render(<Trades label="Trades" />);
    compared.count = 0;
    const [first] = screen.getAllByRole("checkbox", { name: /^Select CUSIP/u });
    if (first === undefined) {
      throw new Error("The table shows no row's checkbox.");
    }
    fireEvent.click(first);
    expect(screen.getByText("1 of 120 selected")).toBeDefined();
    expect(compared.count).toBe(0);
  });

  test("does not sort again when a page turns", () => {
    render(<Trades label="Trades" />);
    compared.count = 0;
    fireEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(screen.getByText("Rows 51–100 of 120")).toBeDefined();
    expect(compared.count).toBe(0);
  });
});
