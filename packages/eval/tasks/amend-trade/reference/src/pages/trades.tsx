/* Every trade the desks booked, in a table filtered by desk and side, each number shown by its display format, each
 * trade's id a link to its page, where it is amended. */

import { DataTable, FilterBar, Page, useFilters, useTelemetry } from "@basis/ui";
import type { DataTableColumn } from "@basis/ui";
import { Link } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { displayFormats, useListTrades } from "#api/client.ts";
import type { Trade } from "#api/client.ts";

import { tradeFilters } from "./trade-filters.ts";

const formats = displayFormats.Trade;

const columns: readonly DataTableColumn<Trade>[] = [
  {
    cell: (row) => (
      <Link to="/trades/$tradeId" params={{ tradeId: String(row.trade_id) }}>
        {row.trade_id}
      </Link>
    ),
    header: "Trade",
    id: "trade_id",
    identifier: true,
    value: (row) => String(row.trade_id),
  },
  { header: "Trade date", id: "trade_date", value: (row) => row.trade_date },
  { header: "Desk", id: "desk", value: (row) => row.desk },
  { header: "Side", id: "side", value: (row) => row.side },
  { header: "CUSIP", id: "cusip", identifier: true, value: (row) => row.cusip },
  { header: "Issuer", id: "issuer", value: (row) => row.issuer },
  {
    format: formats.face,
    header: "Face",
    id: "face",
    value: (row) => row.face,
    variant: "numeric",
  },
  {
    format: formats.price,
    header: "Price",
    id: "price",
    value: (row) => row.price,
    variant: "numeric",
  },
];

function TradesPage(): ReactElement {
  const trades = useListTrades();
  const filters = useFilters(tradeFilters);
  const telemetry = useTelemetry();
  const report = (error: unknown): void => {
    telemetry.error(error, { source: "trades" });
  };
  return (
    <Page title="Trades" description="Every trade the desks booked this week.">
      <FilterBar filters={filters} />
      <DataTable
        label="Trades"
        columns={columns}
        data={trades.data?.data}
        getRowId={(row) => String(row.trade_id)}
        loading={trades.isPending}
        error={trades.error}
        onRetry={() => {
          trades.refetch().catch(report);
        }}
        filterBy={{
          fields: { desk: (row) => row.desk, side: (row) => row.side },
          filters: tradeFilters,
          values: filters.values,
        }}
      />
    </Page>
  );
}

export { TradesPage };
