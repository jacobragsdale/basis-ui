import "#styles.css";

import { DataTable } from "@basis/ui";
import type { DataTableRowAction } from "@basis/ui";
import { useState } from "react";
import type { ReactElement } from "react";
import { describe, expect, test, vi } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { TradeApprovals } from "./data-table-bulk.tsx";

const table = page.getByRole("table", { name: "Trades to approve" });
const approveAny = page.getByRole("button", { name: /^Approve/u });

/** The status column's text, row by row, in the table's order. */
function statuses(): string[] {
  return [...table.element().querySelectorAll("tbody tr")].map(
    (row) => row.lastElementChild?.textContent ?? "",
  );
}

/** Selects the largest trade, on the first page, and the third smallest, on the second. */
async function selectOnTwoPages(): Promise<void> {
  await page.getByRole("checkbox", { name: "Select Buy 91282CRV5" }).click();
  await expect.element(page.getByRole("button", { name: "Approve 1 trade" })).toBeVisible();
  await page.getByRole("button", { name: "Next page" }).click();
  await page.getByRole("checkbox", { name: "Select Buy 91282CRU7" }).click();
}

describe("DataTable's selectionActions, with the selection the page's", () => {
  test("shows the app's actions only while rows are selected, for the rows on every page", async () => {
    await render(<TradeApprovals />);
    await expect.element(table).toBeVisible();
    await expect.element(approveAny).not.toBeInTheDocument();
    await selectOnTwoPages();
    await expect.element(page.getByText("2 of 6 selected")).toBeVisible();
    await expect.element(page.getByRole("button", { name: "Cancel 2 trades" })).toBeVisible();
  });

  test("an action runs on the selected rows, and the buttons go once the page clears the selection", async () => {
    await render(<TradeApprovals />);
    await selectOnTwoPages();
    await page.getByRole("button", { name: "Approve 2 trades" }).click();
    await expect.element(page.getByText("Approved 2 trades.")).toBeVisible();
    await expect.element(page.getByText("0 of 6 selected")).toBeVisible();
    await expect.element(approveAny).not.toBeInTheDocument();
    // The second page, of the two smallest trades, the first of them approved.
    expect(statuses()).toStrictEqual(["Approved", "Pending"]);
  });
});

interface Row {
  readonly id: string;
  readonly cusip: string;
}

const ownRows: readonly Row[] = [
  { cusip: "91282CRF0", id: "a" },
  { cusip: "91282CRT0", id: "b" },
  { cusip: "91282CRU7", id: "c" },
];

/** A table that holds its own selection, two rows a page, whose one action takes the selected rows out. */
function OwnSelection({
  heard,
}: {
  readonly heard: (rows: readonly Row[], ids: readonly string[]) => void;
}): ReactElement {
  const [rows, setRows] = useState(ownRows);
  const actions = (chosen: readonly Row[], ids: readonly string[]): DataTableRowAction[] => {
    heard(chosen, ids);
    return [
      {
        label: `Cancel ${String(ids.length)}`,
        onSelect: () => {
          setRows((all) => all.filter((row) => !ids.includes(row.id)));
        },
        variant: "destructive",
      },
    ];
  };
  return (
    <DataTable
      label="Own selection"
      columns={[{ header: "CUSIP", id: "cusip", value: (row) => row.cusip }]}
      data={rows}
      getRowId={(row) => row.id}
      selectable
      pageSize={2}
      selectionActions={actions}
    />
  );
}

describe("DataTable's selectionActions, with the selection the table's", () => {
  test("is given the selected rows and their ids, across pages", async () => {
    const heard = vi.fn<(rows: readonly Row[], ids: readonly string[]) => void>();
    await render(<OwnSelection heard={heard} />);
    expect(heard).not.toHaveBeenCalled();
    await page.getByRole("checkbox", { name: "Select 91282CRF0" }).click();
    await page.getByRole("button", { name: "Next page" }).click();
    await page.getByRole("checkbox", { name: "Select 91282CRU7" }).click();
    expect(heard).toHaveBeenLastCalledWith([ownRows[0], ownRows[2]], ["a", "c"]);
  });

  test("an action that empties the selection leaves the focus on the count", async () => {
    await render(
      <OwnSelection heard={vi.fn<(rows: readonly Row[], ids: readonly string[]) => void>()} />,
    );
    await page.getByRole("checkbox", { name: "Select 91282CRF0" }).click();
    await page.getByRole("checkbox", { name: "Select 91282CRT0" }).click();
    await page.getByRole("button", { name: "Cancel 2" }).click();
    await expect.element(page.getByRole("button", { name: /^Cancel/u })).not.toBeInTheDocument();
    const count = page.getByText("0 of 1 selected");
    await expect.element(count).toHaveFocus();
    await expect.element(count).toHaveRole("status");
  });
});
