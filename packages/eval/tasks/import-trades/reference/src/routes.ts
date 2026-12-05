/* The desk UI's routes, in AppShell: each page's title and icon in its staticData put it in the sidebar, the breadcrumbs
 * and the command palette. Each page loads with lazyRouteComponent, as its own chunk when it opens. */

import { AppShell, LandmarkIcon, LayoutDashboardIcon, UploadIcon, UsersIcon } from "@basis/ui";
import { createRootRoute, createRoute, lazyRouteComponent } from "@tanstack/react-router";
import { createElement } from "react";

/** Every page in the shell. */
function Shell(): ReturnType<typeof AppShell> {
  return createElement(AppShell, { appName: "Desk UI" });
}

const rootRoute = createRootRoute({ component: Shell });

const homeRoute = createRoute({
  component: lazyRouteComponent(async () => import("./pages/home.tsx"), "HomePage"),
  getParentRoute: () => rootRoute,
  path: "/",
  staticData: { icon: LayoutDashboardIcon, title: "Home" },
});

const bondsRoute = createRoute({
  component: lazyRouteComponent(async () => import("./pages/bonds.tsx"), "BondsPage"),
  getParentRoute: () => rootRoute,
  path: "/bonds",
  staticData: { icon: LandmarkIcon, title: "Bonds" },
});

const desksRoute = createRoute({
  component: lazyRouteComponent(async () => import("./pages/desks.tsx"), "DesksPage"),
  getParentRoute: () => rootRoute,
  path: "/desks",
  staticData: { icon: UsersIcon, title: "Desks" },
});

const importTradesRoute = createRoute({
  component: lazyRouteComponent(
    async () => import("./pages/import-trades.tsx"),
    "ImportTradesPage",
  ),
  getParentRoute: () => rootRoute,
  path: "/import-trades",
  staticData: { icon: UploadIcon, title: "Import trades" },
});

const routeTree = rootRoute.addChildren([homeRoute, bondsRoute, desksRoute, importTradesRoute]);

export { routeTree };
