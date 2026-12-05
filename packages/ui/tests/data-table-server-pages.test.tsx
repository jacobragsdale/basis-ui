// @vitest-environment happy-dom
/* A table of the API's pages given a page or a size below 1, as an app's arithmetic can give it: it reads as the first
 * page of one row, so its status line counts rows and its buttons go somewhere, never "Rows 0–-1" or a page of
 * Infinity. The table's look and its pages in the address are tested in the gallery, in a browser. */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";

import { DataTable, pageSearchSchema } from "#index.ts";
import { atLeastOne, pageOrNone } from "#components/page-number.ts";

afterEach(() => {
  cleanup();
});

interface Trade {
  readonly id: string;
  readonly cusip: string;
}

const trades: readonly Trade[] = [
  { cusip: "91282CRF0", id: "t1" },
  { cusip: "91282CRG8", id: "t2" },
];

describe("a table of the API's pages", () => {
  test("reads a page and a size of 0 as the first page of one row", () => {
    const onPageChange = vi.fn<(page: number) => void>();
    render(
      <DataTable
        label="Trades"
        data={trades.slice(0, 1)}
        getRowId={(row) => row.id}
        columns={[{ header: "CUSIP", id: "cusip", value: (row): string => row.cusip }]}
        serverPages={{ onPageChange, page: 0, pageSize: 0, total: 2 }}
      />,
    );
    expect(screen.getByText("Rows 1–1 of 2")).toBeDefined();
    screen.getByRole("button", { name: "Next page" }).click();
    expect(onPageChange).toHaveBeenCalledWith(2);
  });
});

describe("a page's number", () => {
  test("in the address reads as none past what a double holds exactly, so the first page opens", () => {
    for (const page of [2 ** 53, 1e300, Number.POSITIVE_INFINITY]) {
      expect(pageSearchSchema().parse({ page }).page).toBeUndefined();
    }
  });

  test("is a whole number from 1 a double holds exactly, or none", () => {
    expect([1, 7, 2 ** 53 - 1].map((page) => pageOrNone(page))).toStrictEqual([1, 7, 2 ** 53 - 1]);
    expect([0, -1, 1.5, 2 ** 53, Number.NaN, "2"].map((page) => pageOrNone(page))).toStrictEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
    ]);
  });

  test("reads a page or a size below 1, fractional or not a number as a whole number from 1", () => {
    expect(
      [0, -3, 2.7, Number.NaN, Number.POSITIVE_INFINITY, 50].map((value) => atLeastOne(value)),
    ).toStrictEqual([1, 1, 2, 1, Number.MAX_SAFE_INTEGER, 50]);
  });
});
