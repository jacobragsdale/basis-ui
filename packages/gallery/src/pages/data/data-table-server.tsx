/* DataTable on the data page, of the API's pages: trades the API sends ten at a time, filtered by issuer and desk in a
 * FilterBar, the page and the filters in the address of a router of its own (data-table-server-router.ts). `TradesPage` is the README's sample ("A list the API pages"), but for its page size, ten here so the
 * section stays short, and its `Page`; data-table-server-api.ts stands in for the generated client. */

import { DataTable, FilterBar, useFilters, usePageSearch, useTelemetry } from "@basis/ui";
import type { DataTableColumn } from "@basis/ui";
import { keepPreviousData, useQueryClient } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import type { ReactElement } from "react";

import { Section } from "#pages/section.tsx";

import { getListTradesQueryOptions, useListTrades } from "./data-table-server-api.ts";
import type { Trade } from "./data-table-server-api.ts";
import { serverTradesRouter, tradeFilters } from "./data-table-server-router.ts";

/** How many trades a page asks the API for: ten, so the section stays short; an app's is most often 50. */
const pageSize = 10;

const columns: readonly DataTableColumn<Trade>[] = [
  { header: "Trade", id: "trade_id", identifier: true, value: (row) => row.trade_id },
  { header: "Trade date", id: "trade_date", value: (row) => row.trade_date },
  { header: "Desk", id: "desk", value: (row) => row.desk },
  { header: "Issuer", id: "issuer", value: (row) => row.issuer },
  {
    format: { currency: "USD", decimals: 0, kind: "money" },
    header: "Face",
    id: "face",
    value: (row) => row.face,
    variant: "numeric",
  },
];

function TradesPage(): ReactElement {
  const filters = useFilters(tradeFilters);
  const pages = usePageSearch({ pageSize });
  const params = { ...filters.values, page: pages.page, page_size: pages.pageSize };
  // The page before stays on screen while the next loads, rather than the table emptying at each move.
  const trades = useListTrades(params, { query: { placeholderData: keepPreviousData } });
  const queryClient = useQueryClient();
  const telemetry = useTelemetry();
  const report = (error: unknown): void => {
    telemetry.error(error, { source: "trades" });
  };
  return (
    <div className="flex flex-col gap-4">
      <FilterBar filters={filters} />
      <DataTable
        label="Trades"
        columns={columns}
        data={trades.data?.data.items}
        getRowId={(row: Trade) => String(row.trade_id)}
        error={trades.error}
        onRetry={() => {
          trades.refetch().catch(report);
        }}
        serverPages={{
          ...pages,
          total: trades.data?.data.total,
          stale: trades.isPlaceholderData,
          // The page a button would go to, fetched as the pointer rests on it, so a press shows it at once.
          onPrefetch: (page) => {
            queryClient.query(getListTradesQueryOptions({ ...params, page })).catch(report);
          },
        }}
      />
    </div>
  );
}

const sectionRouter = serverTradesRouter(TradesPage);

function DataTableServerSection(): ReactElement {
  return (
    <Section
      title="DataTable of the API's pages"
      description="Rows the API sends a page at a time: the page and the filters in the address, the status line counting by the API's total, the page before kept on screen while the next loads, and the next fetched as the pointer rests on its button."
    >
      <RouterProvider router={sectionRouter} />
    </Section>
  );
}

export { DataTableServerSection, TradesPage };
