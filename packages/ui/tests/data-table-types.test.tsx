/* DataTable's column ids are typed: written in place, its columns' ids are the only ids a sort or a hidden column may
 * name, so a misspelt one does not compile, and its changes hand the app those ids. Columns built from data, whose ids
 * are plain strings, take any id, as before. The type checker runs these, through `vp check`; the test runs too. */

import { describe, expect, expectTypeOf, test } from "vite-plus/test";

import { DataTable } from "#index.ts";
import type { DataTableColumn, DataTableSort } from "#index.ts";

interface Trade {
  readonly id: string;
  readonly cusip: string;
  readonly price: number;
}

const trades: readonly Trade[] = [{ cusip: "91282CRF0", id: "t1", price: 99.5 }];

type TradeColumn = "cusip" | "price";

describe("DataTable's column ids", () => {
  test("a sort or a hidden column names a column the table has, and its changes hand back those ids", () => {
    const good = (
      <DataTable
        label="Trades"
        data={trades}
        getRowId={(row) => row.id}
        columns={[
          { header: "CUSIP", id: "cusip", value: (row): string => row.cusip },
          { header: "Price", id: "price", value: (row): number => row.price, variant: "numeric" },
        ]}
        defaultSorting={[{ desc: true, id: "price" }]}
        defaultHiddenColumns={["cusip"]}
        onSortingChange={(sorting) => {
          expectTypeOf(sorting).toEqualTypeOf<readonly DataTableSort<TradeColumn>[]>();
        }}
        onHiddenColumnsChange={(hidden) => {
          expectTypeOf(hidden).toEqualTypeOf<readonly TradeColumn[]>();
        }}
      />
    );
    expect(good).toBeDefined();
  });

  test("an id no column has does not compile", () => {
    const sorted = (
      <DataTable
        label="Trades"
        data={trades}
        getRowId={(row) => row.id}
        columns={[
          { header: "Price", id: "price", value: (row): number => row.price, variant: "numeric" },
        ]}
        // @ts-expect-error -- "prce" is no column of the table.
        defaultSorting={[{ id: "prce" }]}
      />
    );
    const held = (
      <DataTable
        label="Trades"
        data={trades}
        getRowId={(row) => row.id}
        columns={[
          { header: "Price", id: "price", value: (row): number => row.price, variant: "numeric" },
        ]}
        // @ts-expect-error -- "cusip" is no column of this table.
        sorting={[{ id: "cusip" }]}
      />
    );
    const hidden = (
      <DataTable
        label="Trades"
        data={trades}
        getRowId={(row) => row.id}
        columns={[
          { header: "Price", id: "price", value: (row): number => row.price, variant: "numeric" },
        ]}
        // @ts-expect-error -- "Price" is the heading, not the id.
        hiddenColumns={["Price"]}
      />
    );
    expect([sorted, held, hidden]).toHaveLength(3);
  });

  test("columns built from data, with plain string ids, take any id", () => {
    const keys: readonly string[] = ["cusip", "price"];
    const columns: DataTableColumn<Trade>[] = keys.map((key) => ({
      header: key,
      id: key,
      value: (row) => String(Object.getOwnPropertyDescriptor(row, key)?.value),
    }));
    const wanted: string = keys[0] ?? "";
    const table = (
      <DataTable
        label="Trades"
        data={trades}
        getRowId={(row) => row.id}
        columns={columns}
        defaultSorting={[{ id: wanted }]}
        hiddenColumns={[wanted]}
        onSortingChange={(sorting) => {
          expectTypeOf(sorting).toEqualTypeOf<readonly DataTableSort[]>();
        }}
      />
    );
    expect(table).toBeDefined();
  });
});
