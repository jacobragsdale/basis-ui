/* The pages main-thread.test.tsx measures, each as a desk would have it: DataTable at its row cap of positions; 2,000
 * trades sorted by their money columns; the same trades under a FilterBar, kept by filterRows; and FileImport, which
 * the test gives a file of 10,000 positions. */

import {
  DataTable,
  FileImport,
  FilterBar,
  filterRows,
  filterSearchSchema,
  useFilters,
} from "@basis/ui";
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import type { ReactElement } from "react";

import {
  actionsFor,
  capped,
  importRows,
  nothing,
  tradeColumns,
  tradeFields,
  tradeFilters,
  trades,
} from "#main-thread-data.ts";
import { positionColumns } from "#pages/data/columns.tsx";
import { positionImportHeaders, positionImportRow } from "#pages/data/import-schema.ts";

/** The positions at the row cap, with selection, the column menus and each row's actions on, as a desk's table would
 * have them, 50 rows a page, its default. */
function CappedTable(): ReactElement {
  return (
    <DataTable
      label="Positions"
      columns={positionColumns}
      data={capped}
      getRowId={(row) => row.id}
      rowLabel={(row) => row.cusip}
      selectable
      rowActions={actionsFor}
    />
  );
}

/** The trades sorted by face, largest first, then proceeds, with selection on. */
function SortedMoneyTable(): ReactElement {
  return (
    <DataTable
      label="Trades"
      columns={tradeColumns}
      data={trades}
      getRowId={(row) => row.id}
      rowLabel={(row) => row.id}
      selectable
      defaultSorting={[{ desc: true, id: "face" }, { id: "proceeds" }]}
    />
  );
}

/** The page: the bar over the trades `filterRows` keeps, in a DataTable. */
function FilteredTradesPage(): ReactElement {
  const filters = useFilters(tradeFilters);
  const rows = filterRows(trades, {
    fields: tradeFields,
    filters: tradeFilters,
    values: filters.values,
  });
  return (
    <div className="flex flex-col gap-4">
      <FilterBar filters={filters} label="Trade filters" resultCount={rows.length} />
      <DataTable label="Trades" columns={tradeColumns} data={rows} getRowId={(row) => row.id} />
    </div>
  );
}

/** A router of the filtered trades alone, in memory, as a test's is. */
function filteredTradesRouter(): ReturnType<typeof createRouter> {
  const rootRoute = createRootRoute();
  const tradesRoute = createRoute({
    component: FilteredTradesPage,
    getParentRoute: () => rootRoute,
    path: "/",
    validateSearch: filterSearchSchema(tradeFilters),
  });
  return createRouter({
    history: createMemoryHistory({ initialEntries: ["/"] }),
    routeTree: rootRoute.addChildren([tradesRoute]),
  });
}

/** The router the filtered trades are shown in: the test renders them once. */
const filteredRouter = filteredTradesRouter();

/** The filtered trades in a router of their own. */
function FilteredTrades(): ReactElement {
  return <RouterProvider router={filteredRouter} />;
}

/** FileImport of positions, up to 10,000 rows, which imports nothing here. */
function PositionsImport(): ReactElement {
  return (
    <FileImport
      schema={positionImportRow}
      headers={positionImportHeaders}
      maxRows={importRows}
      onImport={nothing}
    />
  );
}

export { CappedTable, FilteredTrades, PositionsImport, SortedMoneyTable };
