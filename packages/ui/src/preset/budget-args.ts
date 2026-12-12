/* Budget limits passed by the Vite preset to the task. */
import { TaskError } from "./task-error.ts";
import type { Budget, RouteBudget } from "./budget-options.ts";

const example = 'basisPreset({ budget: { "/": { css: 30, js: 180 } } })';

/** The task's arguments for `budget`, one a route, as `ROUTE=JS,CSS[,WASM]`. */
function budgetArgs(budget: Budget): string[] {
  return Object.entries(budget).map(
    ([route, { js, css, wasm }]) =>
      `${route}=${String(js)},${String(css)}${wasm === undefined ? "" : `,${String(wasm)}`}`,
  );
}

/** The failure for a route whose limits are invalid. */
function notKilobytes(route: string): TaskError {
  return new TaskError(
    `ERROR the budget for ${route} requires positive JS and CSS kilobytes and optional nonnegative WASM kilobytes: give it as ${example} in vite.config.ts.`,
  );
}

/** A budget's kilobytes from the task's argument, or a failure that names the route. */
function kilobytes(route: string, text: string | undefined): number {
  const value = Number(text);
  if (text === undefined || text.trim() === "" || !Number.isFinite(value) || value <= 0) {
    throw notKilobytes(route);
  }
  return value;
}

/** One route's budget from its argument, `ROUTE=JS,CSS[,WASM]`, or a failure that names the route. */
function routeBudget(arg: string): readonly [string, RouteBudget] {
  const separator = arg.lastIndexOf("=");
  const route = separator === -1 ? arg : arg.slice(0, separator);
  if (separator === -1 || !route.startsWith("/")) {
    throw new TaskError(
      `ERROR the budget's route ${route} does not start with /: name each route by its path, as ${example} in vite.config.ts.`,
    );
  }
  const [js, css, wasm, ...rest] = arg.slice(separator + 1).split(",");
  if (rest.length > 0) {
    throw notKilobytes(route);
  }
  return [
    route,
    {
      css: kilobytes(route, css),
      js: kilobytes(route, js),
      ...(wasm === undefined ? {} : { wasm: wasm === "0" ? 0 : kilobytes(route, wasm) }),
    },
  ];
}

/** The budgets the task's arguments carry, or a failure that says how to give them. */
function budgetOf(args: readonly string[]): Budget {
  if (args.length === 0) {
    throw new TaskError(
      `ERROR vp run budget has no routes to weigh: give each route a budget in vite.config.ts, as ${example}, in kilobytes gzipped.`,
    );
  }
  return Object.fromEntries(args.map((arg) => routeBudget(arg)));
}

export { budgetArgs, budgetOf };
