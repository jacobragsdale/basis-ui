/* DataTable's bulk actions on the data page: trades waiting for approval, four a page, whose selection the page holds,
 * with buttons that approve or cancel every selected trade, on any page, shown beside the count while any is
 * selected. Approving marks the trades and clears the selection; cancelling takes them out of the table. */

import { DataTable, numberText } from "@basis/ui";
import type { DataTableRowAction } from "@basis/ui";
import { useState } from "react";
import type { ReactElement } from "react";

import { Section } from "#pages/section.tsx";

interface PendingTrade {
  readonly id: string;
  readonly cusip: string;
  readonly side: "Buy" | "Sell";
  readonly par: number;
  readonly status: "Pending" | "Approved";
}

const pendingTrades: readonly PendingTrade[] = [
  { cusip: "91282CRF0", id: "t1", par: 5_000_000, side: "Buy", status: "Pending" },
  { cusip: "91282CRT0", id: "t2", par: 10_000_000, side: "Sell", status: "Pending" },
  { cusip: "91282CRU7", id: "t3", par: 2_500_000, side: "Buy", status: "Pending" },
  { cusip: "91282CRV5", id: "t4", par: 25_000_000, side: "Buy", status: "Pending" },
  { cusip: "91282CRM5", id: "t5", par: 7_500_000, side: "Sell", status: "Pending" },
  { cusip: "91282CRJ2", id: "t6", par: 1_000_000, side: "Sell", status: "Pending" },
];

/** "1 trade" or "3 trades". */
function tradesText(count: number): string {
  return `${numberText(count, { decimals: 0 })} ${count === 1 ? "trade" : "trades"}`;
}

/** The page's trades, the ids selected, what was last done, and the actions on the selected trades. */
function useApprovals(initial: readonly PendingTrade[]): {
  readonly trades: readonly PendingTrade[];
  readonly selected: readonly string[];
  readonly select: (ids: readonly string[]) => void;
  readonly last: string;
  readonly actions: (rows: readonly PendingTrade[], ids: readonly string[]) => DataTableRowAction[];
} {
  const [trades, setTrades] = useState(initial);
  const [selected, setSelected] = useState<readonly string[]>([]);
  const [last, setLast] = useState("Nothing approved or cancelled yet.");
  const done = (next: readonly PendingTrade[], words: string): void => {
    setTrades(next);
    setSelected([]);
    setLast(words);
  };
  const actions = (rows: readonly PendingTrade[], ids: readonly string[]): DataTableRowAction[] => [
    {
      disabled: rows.every((trade) => trade.status === "Approved"),
      label: `Approve ${tradesText(rows.length)}`,
      onSelect: () => {
        const approved = trades.map((trade) =>
          ids.includes(trade.id) ? { ...trade, status: "Approved" as const } : trade,
        );
        done(approved, `Approved ${tradesText(ids.length)}.`);
      },
    },
    {
      label: `Cancel ${tradesText(rows.length)}`,
      onSelect: () => {
        const kept = trades.filter((trade) => !ids.includes(trade.id));
        done(kept, `Cancelled ${tradesText(ids.length)}.`);
      },
      variant: "destructive",
    },
  ];
  return { actions, last, select: setSelected, selected, trades };
}

/** The trades to approve, with the selection, and what was last done, held by the page. */
function TradeApprovals(): ReactElement {
  const { trades, selected, select, last, actions } = useApprovals(pendingTrades);
  return (
    <div className="flex flex-col gap-2">
      <DataTable
        label="Trades to approve"
        columns={[
          { header: "CUSIP", id: "cusip", identifier: true, value: (row) => row.cusip },
          { header: "Side", id: "side", value: (row) => row.side },
          { header: "Par", id: "par", value: (row) => row.par, variant: "numeric" },
          { header: "Status", id: "status", value: (row) => row.status },
        ]}
        data={trades}
        getRowId={(row) => row.id}
        rowLabel={(row) => `${row.side} ${row.cusip}`}
        defaultSorting={[{ desc: true, id: "par" }]}
        pageSize={4}
        selectable
        selectedIds={selected}
        onSelectionChange={(_rows, ids) => {
          select(ids);
        }}
        selectionActions={actions}
      />
      <output className="text-sm text-muted-foreground">{last}</output>
    </div>
  );
}

function DataTableBulkActionsSection(): ReactElement {
  return (
    <Section
      title="DataTable's bulk actions"
      description="Buttons for every selected row at once, given by selectionActions, beside the count while any row is selected, on any page. Approving marks the trades and clears the selection, which the page holds; cancelling takes them out of the table, and the focus moves to the count."
    >
      <TradeApprovals />
    </Section>
  );
}

export { DataTableBulkActionsSection, TradeApprovals };
