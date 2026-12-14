/* The blotter: trades on Parallax Grid with badges, bars, right-click actions, and CSV export. */

import { Grid, parseLayout } from "@basis/ui/analytics";
import type { Dataset, GridCell, GridMenuItem, LayoutFor } from "@basis/ui/analytics";
import { Page, useTelemetry } from "@basis/ui";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import type { ReactElement } from "react";

import { businessDate } from "#data/business-date.ts";
import { useTrades } from "#data/datasets.ts";
import type { Trade } from "#data/rows.ts";

const columns = [
  "trade_id",
  "trade_date",
  "fund",
  "book",
  "trader",
  "ticker",
  "asset_class",
  "side",
  "quantity",
  "price_local",
  "currency",
  "net_amount_local",
  "broker",
  "venue",
  "status",
] as const satisfies readonly (keyof Trade)[];

const initial = {
  cells: {
    net_amount_local: { from: "zero", kind: "bar" },
    side: {
      kind: "badge",
      values: { Buy: "positive", Cover: "info", Sell: "negative", Short: "warning" },
    },
    status: {
      kind: "badge",
      values: { Cancelled: "negative", Filled: "positive", PartiallyFilled: "warning" },
    },
  },
  columns: [...columns],
  pinned: ["trade_id"],
  sort: [{ column: "trade_id", descending: true }],
  totals: [{ aggregate: "sum", column: "net_amount_local" }],
} satisfies LayoutFor<Trade>;

function BlotterPage(): ReactElement {
  const navigate = useNavigate();
  const telemetry = useTelemetry();
  const report = (error: unknown): void => {
    telemetry.error(error, { source: "blotter" });
  };
  const trades: Dataset = useTrades();
  const [layout, setLayout] = useState(() => parseLayout(initial));
  const menu = (cell: GridCell | null): readonly GridMenuItem[] =>
    cell === null
      ? []
      : [
          {
            label: cell.column === "ticker" ? `Book a trade in ${cell.text}` : "Book a trade",
            onSelect: () => {
              const search = cell.column === "ticker" ? { cusip: cell.text } : {};
              navigate({ search, to: "/book" }).catch(report);
            },
          },
        ];
  return (
    <Page
      title="Blotter"
      description="Two years of the desk's trades: filter, sort, group, and export to CSV."
      layout="fill"
    >
      <Grid
        asOf={businessDate}
        contextMenuItems={menu}
        dataset={trades}
        label="Trades"
        layout={layout}
        onLayoutChange={setLayout}
        rowKey="trade_id"
        selectable
      />
    </Page>
  );
}

export { BlotterPage };
