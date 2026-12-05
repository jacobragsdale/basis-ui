/* The bonds the desks trade, with each one's terms and its price at the close, each number shown by the display
 * format the API declares for it, filtered by sector, the day's change in price signed as a gain or a loss. */

import { DataTable, FilterBar, Num, Page, useFilters, useTelemetry } from "@basis/ui";
import type { DataTableColumn } from "@basis/ui";
import type { ReactElement } from "react";

import { displayFormats, useListBonds } from "#api/client.ts";
import type { BondSummary } from "#api/client.ts";

import { bondFilters } from "./bond-filters.ts";

const formats = displayFormats.BondSummary;

const columns: readonly DataTableColumn<BondSummary>[] = [
  { header: "CUSIP", id: "cusip", identifier: true, value: (row) => row.cusip },
  { header: "Issuer", id: "issuer", value: (row) => row.issuer },
  { header: "Sector", id: "sector", value: (row) => row.sector },
  {
    format: formats.coupon_rate,
    header: "Coupon",
    id: "coupon_rate",
    value: (row) => row.coupon_rate,
    variant: "numeric",
  },
  { header: "Maturity", id: "maturity", value: (row) => row.maturity },
  {
    format: formats.price,
    header: "Price",
    id: "price",
    value: (row) => row.price,
    variant: "numeric",
  },
  {
    cell: (row) => <Num value={row.price_change} decimals={formats.price_change.decimals} signed />,
    header: "Change",
    id: "price_change",
    value: (row) => row.price_change,
    variant: "numeric",
  },
];

function BondsPage(): ReactElement {
  const bonds = useListBonds();
  const filters = useFilters(bondFilters);
  const telemetry = useTelemetry();
  const report = (error: unknown): void => {
    telemetry.error(error, { source: "bonds" });
  };
  return (
    <Page title="Bonds" description="The bonds the desks trade, at the close's prices.">
      <FilterBar filters={filters} />
      <DataTable
        label="Bonds"
        columns={columns}
        data={bonds.data?.data}
        getRowId={(row) => row.cusip}
        loading={bonds.isPending}
        error={bonds.error}
        onRetry={() => {
          bonds.refetch().catch(report);
        }}
        filterBy={{
          fields: { sector: (row) => row.sector },
          filters: bondFilters,
          values: filters.values,
        }}
      />
    </Page>
  );
}

export { BondsPage };
