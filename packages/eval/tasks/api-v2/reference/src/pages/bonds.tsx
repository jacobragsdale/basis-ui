/* The bonds the desks trade, with each one's terms and its price at the close, each number shown by the display
 * format the API declares for it. */

import { DataTable, Page, useTelemetry } from "@basis/ui";
import type { DataTableColumn } from "@basis/ui";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { displayFormats, useSearchBonds } from "#api/client.ts";
import type { BondSummary } from "#api/client.ts";

const formats = displayFormats.BondSummary;

const columns: readonly DataTableColumn<BondSummary>[] = [
  {
    cell: (row) => (
      <Link to="/bonds/$cusip" params={{ cusip: row.cusip }}>
        {row.cusip}
      </Link>
    ),
    header: "CUSIP",
    id: "cusip",
    identifier: true,
    value: (row) => row.cusip,
  },
  { header: "Issuer", id: "issuer", value: (row) => row.issuer },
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
];

function BondsPage(): ReactElement {
  const bonds = useSearchBonds();
  const telemetry = useTelemetry();
  const report = (error: unknown): void => {
    telemetry.error(error, { source: "bonds" });
  };
  return (
    <Page title="Bonds" description="The bonds the desks trade, at the close's prices.">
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
      />
    </Page>
  );
}

export { BondsPage };
