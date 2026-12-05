/* Every trade the desks booked this week, a page at a time as the API sends them, each number shown by its display
 * format and each status as a badge. */

import { Badge, Button, DataTable, Page, useTelemetry } from "@basis/ui";
import type { BadgeProps, DataTableColumn } from "@basis/ui";
import { useState } from "react";
import type { ReactElement } from "react";

import { displayFormats, useListTrades } from "#api/client.ts";
import type { Trade } from "#api/client.ts";

const formats = displayFormats.Trade;

/** How each status looks: a trade still to settle stands out, a cancelled one recedes. */
const statusLook: Readonly<Record<Trade["status"], BadgeProps["variant"]>> = {
  Cancelled: "outline",
  Pending: "info",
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

/** How many trades a page holds. */
const pageSize = 50;

/** Which trades the page shows, of how many, and the buttons to the pages either side. */
function Pager(props: {
  readonly page: number;
  readonly shown: number;
  readonly total: number;
  readonly onPage: (page: number) => void;
}): ReactElement {
  const { page, shown, total, onPage } = props;
  const first = (page - 1) * pageSize + 1;
  const last = first + shown - 1;
  return (
    <div className="flex items-center justify-end gap-2">
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {shown === 0 ? "No trades" : `Trades ${String(first)}–${String(last)} of ${String(total)}`}
      </p>
      <Button
        variant="outline"
        size="sm"
        disabled={page <= 1}
        onClick={() => {
          onPage(page - 1);
        }}
      >
        Previous page
      </Button>
      <Button
        variant="outline"
        size="sm"
        disabled={last >= total}
        onClick={() => {
          onPage(page + 1);
        }}
      >
        Next page
      </Button>
    </div>
  );
}

function TradesPage(): ReactElement {
  const [page, setPage] = useState(1);
  const trades = useListTrades({ page, page_size: pageSize });
  // The next page, when there is one, asked before the trader moves to it, so that it shows at once when they do.
  const hasNext = page * pageSize < (trades.data?.data.total ?? 0);
  useListTrades({ page: page + 1, page_size: pageSize }, { query: { enabled: hasNext } });
  const telemetry = useTelemetry();
  const report = (error: unknown): void => {
    telemetry.error(error, { source: "trades" });
  };
  return (
    <Page title="Trades" description="Every trade the desks booked this week.">
      <DataTable
        label="Trades"
        columns={columns}
        data={trades.data?.data.items}
        getRowId={(row) => String(row.trade_id)}
        loading={trades.isPending}
        error={trades.error}
        onRetry={() => {
          trades.refetch().catch(report);
        }}
      />
      <Pager
        page={page}
        shown={trades.data?.data.items.length ?? 0}
        total={trades.data?.data.total ?? 0}
        onPage={setPage}
      />
    </Page>
  );
}

export { TradesPage };
