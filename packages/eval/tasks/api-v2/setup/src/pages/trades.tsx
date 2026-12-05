/* Every trade the desks booked this week, each number shown by its display format and each status as a badge. */

import { Badge, DataTable, Page, useTelemetry } from "@basis/ui";
import type { BadgeProps, DataTableColumn } from "@basis/ui";
import type { ReactElement } from "react";

import { displayFormats, useListTrades } from "#api/client.ts";
import type { Trade } from "#api/client.ts";

const formats = displayFormats.Trade;

/** How each status looks: a trade still to settle stands out, a cancelled one recedes. */
const statusLook: Readonly<Record<Trade["status"], BadgeProps["variant"]>> = {
  Booked: "info",
  Cancelled: "outline",
  Settled: "success",
};

const columns: readonly DataTableColumn<Trade>[] = [
  { header: "Trade", id: "trade_id", identifier: true, value: (row) => row.trade_id },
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
  {
    cell: (row) => (
      <Badge variant={statusLook[row.status]} dot>
        {row.status}
      </Badge>
    ),
    header: "Status",
    id: "status",
    value: (row) => row.status,
  },
];

function TradesPage(): ReactElement {
  const trades = useListTrades();
  const telemetry = useTelemetry();
  const report = (error: unknown): void => {
    telemetry.error(error, { source: "trades" });
  };
  return (
    <Page title="Trades" description="Every trade the desks booked this week.">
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
      />
    </Page>
  );
}

export { TradesPage };
