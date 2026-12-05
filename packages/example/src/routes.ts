/* The app's routes, inside AppShell, each titled for its sidebar, breadcrumbs and command palette: the day count
 * conventions at `/`, filtered by its search parameters, one bond at `/bonds/$security`, and the form that records a
 * settlement at `/settlements/new`. Each page loads with lazyRouteComponent, as its own chunk when it opens, as the
 * template's do, so the first page loads no other page's code. */

import { AppShell, CalendarIcon, PlusIcon, filterSearchSchema } from "@basis/ui";
import { createRootRoute, createRoute, lazyRouteComponent } from "@tanstack/react-router";
import { createElement } from "react";

import { conventionFilters } from "./pages/conventions-filters.ts";

/** Every page in the shell: the sidebar of the pages below, the breadcrumbs, Ctrl+K and `?`. */
function Shell(): ReturnType<typeof AppShell> {
  return createElement(AppShell, { appName: "Accruals" });
}

const rootRoute = createRootRoute({ component: Shell });

const conventionsRoute = createRoute({
  component: lazyRouteComponent(async () => import("./pages/conventions.tsx"), "ConventionsPage"),
  getParentRoute: () => rootRoute,
  path: "/",
  staticData: { icon: CalendarIcon, title: "Day count conventions" },
  // The filter bar's search parameters, typed by its filters.
  validateSearch: filterSearchSchema(conventionFilters),
});

const bondRoute = createRoute({
  component: lazyRouteComponent(async () => import("./pages/bond.tsx"), "BondPage"),
  getParentRoute: () => rootRoute,
  path: "/bonds/$security",
  staticData: { title: "Bond" },
});

const settlementRoute = createRoute({
  component: lazyRouteComponent(async () => import("./pages/settlement.tsx"), "SettlementPage"),
  getParentRoute: () => rootRoute,
  path: "/settlements/new",
  staticData: { icon: PlusIcon, title: "Record a settlement" },
});

const routeTree = rootRoute.addChildren([conventionsRoute, bondRoute, settlementRoute]);

export { routeTree };
