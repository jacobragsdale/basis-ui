/* The routes an app opts out of `checkRoutes` with its `skip`: each a route with a parameter and no sample, with the
 * reason its page cannot be opened in a test. A skip that names no route, a route that can be opened, or no reason
 * fails, so a skip never outlives its reason unseen. */

import type { RoutePlan } from "./route-samples.ts";

/** Each route an app opts out of `checkRoutes`, by its path as the router writes it, with the reason it is not opened,
 * such as `{ "/runs/$run": "a run's id is made by the API as the run starts, and no fixture can hold one" }`. */
type RouteSkips = Readonly<Record<string, string>>;

/** A route that is not opened, as `checkRoutes`' `skip` asks, with the reason it gives. */
interface RouteSkip {
  readonly route: string;
  readonly reason: string;
}

/** Why `skip`'s entry for `route` cannot be kept, if it cannot: a skip is for a route with a parameter and no sample,
 * and says why. */
function skipProblem(
  route: string,
  reason: string,
  plan: RoutePlan | undefined,
): string | undefined {
  if (plan === undefined) {
    return `ERROR checkRoutes' skip names ${route}, which is no route of the router: remove it, or name the route as the router writes its path, such as /bonds/$security.`;
  }
  if (reason.trim() === "") {
    return `ERROR checkRoutes' skip gives ${route} no reason: say why its page cannot be opened in a test, or remove it and give the route a sample.`;
  }
  if ("problem" in plan) {
    return undefined;
  }
  const opened =
    "path" in plan && plan.from !== undefined
      ? `at ${plan.path}, from ${plan.from}`
      : "at its own path, since it takes no parameter";
  return `ERROR checkRoutes' skip names ${route}, which can be opened ${opened}: remove it from skip, so its page is checked.`;
}

/** The plan for each route `skip` names: skipped with its reason, or a problem when the skip cannot be kept. */
function skipPlans(plans: readonly RoutePlan[], skip: RouteSkips): readonly RoutePlan[] {
  const byRoute = new Map(plans.map((plan) => [plan.route, plan]));
  const skipped = Object.entries(skip).map(([route, reason]): RoutePlan => {
    const problem = skipProblem(route, reason, byRoute.get(route));
    return problem === undefined ? { reason, route } : { problem, route };
  });
  const named = new Set(Object.keys(skip));
  return [...plans.filter(({ route }) => !named.has(route)), ...skipped];
}

export { skipPlans };
export type { RouteSkip, RouteSkips };
