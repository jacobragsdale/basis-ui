import "#styles.css";

import { DataTable } from "@basis/ui";
import { expect, test, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { positionColumns } from "./columns.tsx";
import { positions } from "./fixtures.ts";

test.each([1, 2])(
  "Enter follows rowHref with a custom first cell and %i visible columns",
  async (count) => {
    const screen = await render(
      <DataTable
        label="Positions"
        columns={positionColumns.slice(0, count)}
        data={positions.slice(0, 1)}
        getRowId={(row) => row.id}
        rowHref={() => "#row"}
      />,
    );
    const row = screen.getByRole("row").last().element();
    const clicked = vi.fn((event: Event) => {
      event.preventDefault();
    });
    row.addEventListener("click", clicked);
    if (row instanceof HTMLElement) {
      row.focus();
    }
    await userEvent.keyboard("{Enter}");
    expect(clicked).toHaveBeenCalledOnce();
    const target = clicked.mock.calls[0]?.[0].target;
    expect(target instanceof Element && target.getAttribute("href")).toBe("#row");
  },
);

test("server pages ignore local filters and delegate export to the API", async () => {
  const onExport = vi.fn();
  const props = {
    filterable: true,
    exportable: true,
    filter: "missing",
    serverPages: { page: 1, pageSize: 2, total: 10, onPageChange: vi.fn(), onExport },
  };
  const screen = await render(
    // @ts-expect-error -- a JavaScript caller can still request incompatible local tools.
    <DataTable
      label="Positions"
      columns={positionColumns}
      data={positions.slice(0, 2)}
      getRowId={(row) => row.id}
      {...props}
    />,
  );
  expect(screen.getByRole("row").elements()).toHaveLength(3);
  expect(screen.getByRole("searchbox").elements()).toHaveLength(0);
  await screen.getByRole("button", { name: "Export CSV" }).click();
  expect(onExport).toHaveBeenCalledOnce();
});
