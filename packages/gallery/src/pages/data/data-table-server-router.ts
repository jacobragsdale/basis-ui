/* The data page's table of the API's pages: its filters, the route's search parameters, the filters and the page, and
 * a router of its page alone, in memory, as a test's is, so the gallery's own address is left alone. */

import { defineFilters, filterSearchSchema, pageSearchSchema } from "@basis/ui";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import type { ReactElement } from "react";

import type { Desk } from "./data-table-server-api.ts";

const tradeFilters = defineFilters({
  issuer: { kind: "text", label: "Issuer", placeholder: "Search issuers" },
  desk: { kind: "choice", label: "Desk", options: ["Rates", "Credit", "Agency"] satisfies Desk[] },
});

/** The route's search parameters: the filters and the page. */
const tradesSearch = filterSearchSchema(tradeFilters).extend(pageSearchSchema().shape);

/** A router of `page` alone, in memory, opened at `address`, such as `/?page=3`. */
function serverTradesRouter(
  page: () => ReactElement,
  address = "/",
): ReturnType<typeof createRouter> {
  const rootRoute = createRootRoute();
  const routeTree = rootRoute.addChildren([
    createRoute({
      component: page,
      getParentRoute: () => rootRoute,
      path: "/",
      validateSearch: tradesSearch,
    }),
  ]);
  return createRouter({ history: createMemoryHistory({ initialEntries: [address] }), routeTree });
}

export { serverTradesRouter, tradeFilters };
