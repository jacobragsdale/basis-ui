/* The budget task the preset gives every app, run by Node in the app's root after `vp build`:
 *
 *   vp run budget
 *
 * It serves the app's `dist/` on a free port, with `/api` answered from the app's `fixtures/` (budget-serve.ts), and
 * opens each route in headless Chromium, each in a fresh browser context so nothing comes from a cache, signed in as a
 * stand-in user (budget-page.ts), as the production build signs a user in. It weighs what the route loaded once its
 * page showed and its requests went quiet: every JavaScript, WebAssembly and CSS file of the build the page asked for, its lazy
 * chunks' and workers' included, by the `.gz` file `vp build` wrote beside it, or gzipped here when the file is too
 * small to have one.
 *
 * The routes are those the app's budget names, then each other route of the app's router, held to the largest budget
 * the app gives, so a new page needs no step to be weighed; a route with a parameter is opened at a fixture's value, as
 * `checkRoutes` opens it. It prints one line a route, and fails with an `ERROR` line for each route over its budget,
 * naming its largest files and what grew since it last passed (budget-record.ts), and for each whose page never showed,
 * whose weight would be the shell's alone. */

import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { gzipSync } from "node:zlib";

import type { Browser, BrowserContext } from "playwright";

import { routeSamples } from "#testing/route-samples.ts";

import { budgetOf, kindOf, verdict } from "./budget-options.ts";
import type { AssetKind, Budget, RouteWeight } from "./budget-options.ts";
import { answerSignIn, notShownLine, shownState } from "./budget-page.ts";
import type { Shown } from "./budget-page.ts";
import { entryScripts, readPassed, recordPassed } from "./budget-record.ts";
import { fileFor, serveBuild } from "./budget-serve.ts";
import { fixtureParameters, readFixtures } from "./fixture-files.ts";
import { launch, open } from "./shot-page.ts";
import { patternOf } from "./shot-routes.ts";
import { readArgs } from "./task-args.ts";
import { TaskError } from "./task-error.ts";

/** A file's size gzipped: its `.gz` beside it when the build wrote one, else gzipped now at the build's level. */
function gzippedSize(file: string): number {
  const written = `${file}.gz`;
  return existsSync(written)
    ? statSync(written).size
    : gzipSync(readFileSync(file), { level: 9 }).length;
}

/** The JavaScript, WebAssembly and CSS among `files` of `dist`, gzipped, in bytes, each and in all. */
function weigh(route: string, dist: string, files: Iterable<string>): RouteWeight {
  const loaded = [...files].flatMap((file) =>
    kindOf(file) === undefined
      ? []
      : [{ bytes: gzippedSize(file), file: path.relative(dist, file).replaceAll("\\", "/") }],
  );
  const total = (kind: AssetKind): number =>
    loaded.filter(({ file }) => kindOf(file) === kind).reduce((sum, { bytes }) => sum + bytes, 0);
  return { css: total("css"), files: loaded, js: total("js"), wasm: total("wasm"), route };
}

/** Where the build is served, and the folder it is served from. */
interface Served {
  readonly origin: string;
  readonly dist: string;
}

/** A route weighed, and how its page came out. */
interface Weighed {
  readonly weight: RouteWeight;
  readonly shown: Shown;
}

/** How long the page's requests must have stopped for it to count as quiet, at most how long that is waited for, and
 * how often it is looked at. */
const quietMs = 500;
const quietLimitMs = 10_000;
const pollMs = 50;

/** Every file of the build the context's pages and workers ask for, and a wait until none is in flight. */
function recordFiles(
  context: BrowserContext,
  { origin, dist }: Served,
): { readonly files: ReadonlySet<string>; readonly quiet: () => Promise<void> } {
  const files = new Set<string>();
  const activity = { inFlight: 0, last: performance.now() };
  context.on("request", (request) => {
    activity.inFlight += 1;
    activity.last = performance.now();
    const url = new URL(request.url());
    const file = url.origin === origin ? fileFor(dist, url.pathname) : undefined;
    if (file !== undefined) {
      files.add(file);
    }
  });
  const settled = (): void => {
    activity.inFlight = Math.max(0, activity.inFlight - 1);
    activity.last = performance.now();
  };
  context.on("requestfinished", settled);
  context.on("requestfailed", settled);
  const quiet = async (waited = 0): Promise<void> => {
    const still = activity.inFlight === 0 && performance.now() - activity.last >= quietMs;
    if (still || waited >= quietLimitMs) {
      return;
    }
    await sleep(pollMs);
    await quiet(waited + pollMs);
  };
  return { files, quiet };
}

/** What opening `route` loads, in a fresh context of its own, signed in, once its page shows and its requests stop:
 * every file of the build the page or its workers ask for. */
async function weighRoute(browser: Browser, served: Served, route: string): Promise<Weighed> {
  const context = await browser.newContext();
  try {
    await answerSignIn(context, served.origin);
    const { files, quiet } = recordFiles(context, served);
    const page = await context.newPage();
    await open(page, `${served.origin}${route}`, 0);
    const shown = await shownState(page);
    await quiet();
    return { shown, weight: weigh(route, served.dist, files) };
  } finally {
    await context.close();
  }
}

/** How many routes are weighed at once: each page runs the app, parallax's engine among it. */
const atOnce = 3;

/** `weigh` of each of `routes`, `atOnce` at a time, in their order. */
async function inTurn(
  routes: readonly string[],
  weighOne: (route: string) => Promise<Weighed>,
): Promise<readonly Weighed[]> {
  if (routes.length === 0) {
    return [];
  }
  const now = await Promise.all(routes.slice(0, atOnce).map(async (route) => weighOne(route)));
  return [...now, ...(await inTurn(routes.slice(atOnce), weighOne))];
}

/** The router's paths the budget names no page of: each with the page it is opened at, or the line that says it cannot
 * be opened, a path with a parameter no fixture gives a value. */
function unnamedRoutes(
  root: string,
  paths: readonly string[],
  budget: Budget,
): { readonly pages: readonly string[]; readonly problems: readonly string[] } {
  const named = Object.keys(budget).map(
    (route) => new URL(route, "http://budget.invalid").pathname,
  );
  const unnamed = paths.filter(
    (routePath) =>
      routePath.startsWith("/") && !named.some((page) => patternOf(routePath).test(page)),
  );
  const { fixtures } = readFixtures(root, { records: false });
  const plans = routeSamples(unnamed, { fixtures, parameters: fixtureParameters(root, fixtures) });
  return {
    pages: plans.flatMap((plan) => ("path" in plan ? [plan.path] : [])),
    problems: plans.flatMap((plan) =>
      "problem" in plan
        ? [
            `ERROR ${plan.route} has no budget, and no fixture in fixtures/ gives its parameter a value, so it was not weighed: give one of its pages a budget in vite.config.ts, as "${plan.route.replaceAll(/\$[^/]*/gu, "VALUE")}": { css: 30, js: 300 }, with the kilobytes it may load.`,
          ]
        : [],
    ),
  };
}

/** Each route weighed: those the budget names, then the router's others. */
async function weighApp(
  root: string,
  served: Served,
  budget: Budget,
): Promise<{ readonly weighed: readonly Weighed[]; readonly problems: readonly string[] }> {
  const browser = await launch("budget");
  try {
    const weighOne = async (route: string): Promise<Weighed> => weighRoute(browser, served, route);
    const named = await inTurn(Object.keys(budget), weighOne);
    const paths = named.flatMap(({ shown }) => (shown.kind === "shown" ? shown.paths : []));
    const unnamed = unnamedRoutes(root, [...new Set(paths)], budget);
    return {
      problems: unnamed.problems,
      weighed: [...named, ...(await inTurn(unnamed.pages, weighOne))],
    };
  } finally {
    await browser.close();
  }
}

/** The lines of the routes `found` weighed against `budget`, each route's page that never showed and each route that
 * could not be opened, and whether any failed; the routes that passed are recorded as their last pass. */
function judge(
  root: string,
  budget: Budget,
  {
    weighed,
    problems,
  }: { readonly weighed: readonly Weighed[]; readonly problems: readonly string[] },
): { readonly failed: boolean; readonly lines: readonly string[] } {
  const notShown = weighed.flatMap(({ shown, weight }) => notShownLine(weight.route, shown) ?? []);
  const shownWeights = weighed.flatMap(({ shown, weight }) =>
    shown.kind === "shown" ? [weight] : [],
  );
  const history = {
    entries: entryScripts(readFileSync(path.join(root, "dist/index.html"), "utf8")),
    passed: readPassed(root),
  };
  const judged = verdict(shownWeights, budget, history);
  recordPassed(root, judged.passed);
  return {
    failed: judged.over || notShown.length > 0 || problems.length > 0,
    lines: [...judged.lines, ...notShown, ...problems],
  };
}

/** The app's build, or the failure that says there is none to weigh. */
function builtDist(root: string): string {
  const dist = path.join(root, "dist");
  if (!existsSync(path.join(dist, "index.html"))) {
    throw new TaskError(
      "ERROR dist/index.html is missing, so there is no build to weigh: run vp build, then vp run budget again.",
    );
  }
  return dist;
}

/** Weighs each route of the app against its budget, from the budget the arguments carry, and says how each did. */
async function budgetTask(root: string, args: readonly string[]): Promise<string> {
  const usage =
    'give each route a budget in vite.config.ts, as basisPreset({ budget: { "/": { css: 30, js: 180 } } }), then run vp run budget';
  const budget = budgetOf(readArgs(args, { flags: {}, task: "vp run budget", usage }).positionals);
  const dist = builtDist(root);
  const { server, origin } = await serveBuild(root, dist);
  // Closed whatever happens, the browser's launch included, so a failure ends the task rather than its server holding
  // it open.
  const found = await weighApp(root, { dist, origin }, budget).finally(() => {
    server.close();
  });
  const { failed, lines } = judge(root, budget, found);
  if (failed) {
    throw new TaskError(lines.join("\n"));
  }
  return lines.join("\n");
}

export { budgetTask };
