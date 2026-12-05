/* The desk UI's routes, in AppShell: each page's title and icon in its staticData put it in the sidebar, the breadcrumbs
 * and the command palette. Each page loads with lazyRouteComponent, as its own chunk when it opens. */

import { AppShell, GaugeIcon, LandmarkIcon, LayoutDashboardIcon, UsersIcon } from "@basis/ui";
import { createRootRoute, createRoute, lazyRouteComponent } from "@tanstack/react-router";
import { createElement } from "react";
import { z } from "zod";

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

const riskRoute = createRoute({
  component: lazyRouteComponent(async () => import("./pages/risk.tsx"), "RiskPage"),
  getParentRoute: () => rootRoute,
  path: "/risk",
  staticData: { icon: GaugeIcon, title: "Desk risk" },
});

/** The desk and sector whose positions the positions page shows, each left out for every one. */
const behind = z.object({ desk: z.string().optional(), sector: z.string().optional() });

const riskPositionsRoute = createRoute({
  component: lazyRouteComponent(
    async () => import("./pages/risk-positions.tsx"),
    "RiskPositionsPage",
  ),
  getParentRoute: () => rootRoute,
  path: "/risk/positions",
  staticData: { title: "Positions" },
  validateSearch: behind,
});

const routeTree = rootRoute.addChildren([
  homeRoute,
  bondsRoute,
  desksRoute,
  riskRoute,
  riskPositionsRoute,
]);

export { routeTree };
