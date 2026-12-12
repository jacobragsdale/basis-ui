/* The blotter: 1,000,000 trades on the grid, filtered by the FilterBar in the address, its layout saved as
 * views, its cells drawn as badges and bars, its right-click menu opening a bond's page or booking against it, and its
 * export in the toolbar. */

import { Grid, checkLayout, parseLayout } from "@basis/ui/analytics";
import type { Dataset, GridCell, GridMenuItem, Layout, LayoutFor } from "@basis/ui/analytics";
import {
  FilterBar,
  Page,
  SavedViews,
  browserViewStore,
  filterSearchSchema,
  useFilters,
  useTelemetry,
} from "@basis/ui";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import type { ReactElement } from "react";
import { z } from "zod";

import { businessDate } from "#data/business-date.ts";
import { useTrades } from "#data/datasets.ts";
import type { Trade } from "#data/rows.ts";
import { layoutFilters, tradeFilters } from "#data/trade-filters.ts";

/** What a saved view of the blotter holds: the filters, and the grid's sorts and groups. */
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

/** Older saved views only held sort and group_by. */
const column = z.enum(columns);
const sort = z.object({ column, descending: z.boolean().optional() });
const legacy = z.object({
  group_by: z.array(z.enum(columns)),
  sort: z.array(sort),
});
const viewSchema = z.object({ filters: filterSearchSchema(tradeFilters), layout: z.unknown() });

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

const store = browserViewStore({
  key: "showcase.blotter",
  parse: (state) => {
    const view = viewSchema.safeParse(state).data;
    const old = legacy.safeParse(state).data;
    const checked = checkLayout(
      view?.layout ?? (old === undefined ? undefined : { ...initial, ...old }),
    );
    return checked.ok && view !== undefined
      ? { filters: view.filters, layout: checked.layout }
      : undefined;
  },
});

/** Search and open groups belong to the current session. The dataset comes from the page. */
function savedLayout(layout: Layout): Layout {
  return { ...layout, dataset: "", expanded: [], search: "" };
}

function BlotterPage(): ReactElement {
  const filters = useFilters(tradeFilters);
  const navigate = useNavigate();
  const telemetry = useTelemetry();
  const report = (error: unknown): void => {
    telemetry.error(error, { source: "blotter" });
  };
  // A stored layout is checked at runtime, including legacy views.
  const trades: Dataset = useTrades();
  const [layout, setLayout] = useState(() => parseLayout(initial));
  const view = { filters: filters.values, layout: savedLayout(layout) };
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
      description="Two years of the desk's trades, 1,000,000 of them: filter, sort, group, save a view, export."
      layout="fill"
      actions={
        <SavedViews
          label="Blotter views"
          applyDefault={layoutFilters(filters.values).length === 0}
          store={store}
          state={view}
          onApply={(saved) => {
            setLayout(saved.layout);
            filters.setAll(saved.filters);
          }}
        />
      }
    >
      <FilterBar filters={filters} />
      <Grid
        asOf={businessDate}
        contextMenuItems={menu}
        dataset={trades}
        label="Trades"
        externalFilters={layoutFilters(filters.values)}
        layout={layout}
        onLayoutChange={setLayout}
        rowKey="trade_id"
        selectable
      />
    </Page>
  );
}

export { BlotterPage };
