/* A router of the workbench page's blotter alone, in memory, as a page's would be, its selection in `selected`. */

import { masterDetailSearchSchema } from "@basis/ui";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";

import { Blotter } from "./blotter.tsx";

/** The blotter's router, opened at `/` with `search` as its query, such as `?selected=T-1001`. */
function blotterRouter(search = ""): ReturnType<typeof createRouter> {
  const rootRoute = createRootRoute();
  const routeTree = rootRoute.addChildren([
    createRoute({
      component: Blotter,
      getParentRoute: () => rootRoute,
      path: "/",
      validateSearch: masterDetailSearchSchema("selected"),
    }),
  ]);
  return createRouter({
    history: createMemoryHistory({ initialEntries: [`/${search}`] }),
    routeTree,
  });
}

export { blotterRouter };
