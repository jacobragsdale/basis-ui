/* Every trade the desks booked, in a table filtered by desk and side, each number shown by its display format, under
 * each desk's net face for the trades shown. */

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  DataTable,
  DescriptionList,
  FilterBar,
  Formatted,
  Page,
  filterRows,
  useFilters,
  useTelemetry,
} from "@basis/ui";
import type { DataTableColumn } from "@basis/ui";
import type { ReactElement } from "react";

import { displayFormats, useListTrades } from "#api/client.ts";
import type { Trade } from "#api/client.ts";

import { tradeFilters } from "./trade-filters.ts";
import { netFaceByDesk } from "./trade-totals.ts";

const formats = displayFormats.Trade;

const columns: readonly DataTableColumn<Trade>[] = [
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

/** The fields each filter reads from a trade. */
const tradeFields = { desk: (row: Trade) => row.desk, side: (row: Trade) => row.side };

/** Each desk's net face over `trades`, as money. */
function NetFace({ trades }: { readonly trades: readonly Trade[] }): ReactElement {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Net face by desk</CardTitle>
        <CardDescription>Bought less sold, for the trades shown.</CardDescription>
      </CardHeader>
      <CardContent>
        <section aria-label="Net face by desk">
          <DescriptionList
            columns={3}
            items={netFaceByDesk(trades).map(({ desk, net }) => ({
              description: <Formatted value={net} format={formats.face} />,
              term: desk,
            }))}
          />
        </section>
      </CardContent>
    </Card>
  );
}

function TradesPage(): ReactElement {
  const trades = useListTrades();
  const filters = useFilters(tradeFilters);
  const telemetry = useTelemetry();
  const report = (error: unknown): void => {
    telemetry.error(error, { source: "trades" });
  };
  const shown = filterRows(trades.data?.data ?? [], {
    fields: tradeFields,
    filters: tradeFilters,
    values: filters.values,
  });
  return (
    <Page title="Trades" description="Every trade the desks booked this week.">
      <FilterBar filters={filters} />
      <NetFace trades={trades.data?.data ?? []} />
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
        filterBy={{ fields: tradeFields, filters: tradeFilters, values: filters.values }}
      />
    </Page>
  );
}

export { TradesPage };
