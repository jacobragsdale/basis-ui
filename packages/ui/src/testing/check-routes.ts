/* `checkRoutes(routeTree)`: every route of the app, rendered in BasisApp on the app's fixtures, answered as `vp dev`'s
 * fixture mode answers them (src/fixtures/handlers.ts), with no browser. One test for each route fails, with one
 * `ERROR` line for each thing wrong, ending with its fix, when the page
 *
 * - asks for something nothing answers, in fixture mode's own words;
 * - is answered by orval's generated handler, whose made-up data proves nothing about the page;
 * - reports an error to telemetry: a failed query or mutation, or an error its route or the error boundary caught;
 * - raises an error toast through `toastError`;
 * - writes an error to the console;
 * - never finishes loading;
 * - or breaks a rule of axe's (axe.ts).
 *
 * A route with a parameter and no sample fails too, unless `skip` names it with a reason. Once every route's test has
 * run, each fixture of a GET that no page asked for is listed in a `WARNING` line, which fails nothing.
 *
 * ctzd's agents take no screenshots, so this is their look at every page. The fixtures come from `fixtures/`
 * (fixture-sources.ts); `.fixtures/`, whose records differ from one desktop to the next, is never read. It does not
 * read what a page shows, nor press anything: a test of the page's own does. */

import { render } from "@testing-library/react";
import type { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import type { AnyRoute, AnyRouter } from "@tanstack/react-router";
import { createElement } from "react";
import { afterAll, describe, test, vi } from "vite-plus/test";

import { fixtureHandlers } from "#fixtures/handlers.ts";
import { BasisApp } from "#shell/basis-app.tsx";
import { createQueryClient } from "#shell/query-client.ts";
import type { SignIn } from "#shell/sign-in.ts";
import { anonymousSignIn } from "#shell/sign-in.ts";
import { onErrorToast } from "#shell/toast-error.tsx";

import { violationText } from "./axe-rules.ts";
import { axeViolations } from "./axe.ts";
import { loadSources } from "./fixture-sources.ts";
import type { RouteSources } from "./fixture-sources.ts";
import type { MockApi } from "./mock-api.ts";
import { mockApi } from "./mock-api.ts";
import { settled } from "./page-load.ts";
import { nothingFound, recordingTelemetry, reportedLines } from "./page-report.ts";
import type { Found } from "./page-report.ts";
import { routeSamples } from "./route-samples.ts";
import type { RouteParams, RouteSample, RouteSkips } from "./route-samples.ts";
import { testRouter } from "./test-router.ts";
import type { TestRouterOptions } from "./test-router.ts";
import { warnUnasked } from "./unasked-fixtures.ts";

interface CheckRoutesOptions {
  /** A sample for each route with a parameter that no fixture gives, such as
   * `{ "/bonds/$security": { security: "US91282CRF04" } }`. A route without one fails, with a line that says how to
   * give one. */
  readonly params?: RouteParams;
  /** Each route with a parameter that cannot be opened in a test, by its path as the router writes it, with the
   * reason, such as `{ "/runs/$run": "a run's id is made by the API as the run starts" }`. Its test is skipped, named
   * with the reason; a route named here that has a sample, or no parameter, fails, as does one with no reason. */
  readonly skip?: RouteSkips;
  /** The sign-in adapter: `anonymousSignIn()` unless set, or `fakeSignIn()` for a signed-in user. */
  readonly signIn?: SignIn;
  /** The app's own router options, as its `router.ts` gives `createRouter`, but the route tree and the history: its
   * `context`, `basepath` or search serializer. A function of the query client BasisApp holds makes them for a context
   * that carries it: `(queryClient) => ({ context: { queryClient } })`. */
  readonly router?: TestRouterOptions;
}

/** How long a page may take to load before its test fails. */
const settleMs = 10_000;
const millisecondsPerSecond = 1000;

/** How long one route's test may take: loading, then axe, which takes a second or two on a large page. */
const testMs = 30_000;

/** One page to check: the app's routes, the page's path, what answers its requests and through what, the user it is
 * opened as, and how long it may take to load. */
interface PageCheck {
  readonly routeTree: AnyRoute;
  readonly path: string;
  readonly sources: RouteSources;
  readonly api: MockApi;
  readonly signIn?: SignIn | undefined;
  readonly router?: TestRouterOptions | undefined;
  readonly limitMs?: number;
  /** Where the file of each fixture that answered the page is added, if anywhere. */
  readonly asked?: Set<string>;
}

/** Starts keeping what the page reports: its requests nothing answers, or a generated handler answers, through fixture
 * mode's telemetry, its error toasts and its console errors. Returns the function that stops it, and adds the fixtures
 * that answered the page to `check.asked`. */
function watch(check: PageCheck, found: Found): () => void {
  const { sources, api } = check;
  api.use(
    ...fixtureHandlers({
      fixtures: sources.fixtures,
      generated: sources.generated,
      records: [],
      telemetry: recordingTelemetry(found),
    }),
  );
  const logs = vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    found.logged.push(args);
  });
  const stopToasts = onErrorToast((raised) => {
    found.toasts.push(raised);
  });
  return () => {
    stopToasts();
    logs.mockRestore();
    api.reset();
    for (const file of found.files) {
      check.asked?.add(file);
    }
  };
}

/** The line for a page still loading when its time ran out, with what kept it loading, or none. */
function loadingLines(path: string, busy: readonly string[], limitMs: number): readonly string[] {
  if (busy.length === 0) {
    return [];
  }
  const seconds = String(limitMs / millisecondsPerSecond);
  return [
    `ERROR ${path}: was still loading after ${seconds} s, with ${busy.join(", ")} in flight: answer each request the page makes with a fixture, or end what keeps it loading.`,
  ];
}

/** The page `check` names, rendered in BasisApp on a memory history, reporting to `found`. */
function renderPage(
  check: PageCheck,
  found: Found,
): {
  readonly router: AnyRouter;
  readonly queryClient: QueryClient;
  readonly unmount: () => void;
} {
  const { routeTree, path, signIn = anonymousSignIn() } = check;
  const queryClient = createQueryClient();
  const router = testRouter({ options: check.router, path, queryClient, routeTree });
  const telemetry = recordingTelemetry(found);
  const { unmount } = render(createElement(BasisApp, { queryClient, router, signIn, telemetry }));
  return {
    queryClient,
    router,
    unmount: () => {
      unmount();
      queryClient.clear();
    },
  };
}

/** Every problem with the page at `path`: rendered in BasisApp, its requests answered by `sources` through `api`,
 * then checked by axe once it has loaded. Each line names the page by its path. */
async function routeProblems(check: PageCheck): Promise<readonly string[]> {
  const { path, limitMs = settleMs } = check;
  const found = nothingFound();
  const stop = watch(check, found);
  const page = renderPage(check, found);
  try {
    const busy = await settled(page.router, page.queryClient, limitMs);
    const violations = await axeViolations(document);
    return [
      ...reportedLines(path, found, check.sources.operations),
      ...loadingLines(path, busy, limitMs),
      ...violations.map((violation) => `ERROR ${path}: ${violationText(violation)}`),
    ];
  } finally {
    page.unmount();
    stop();
  }
}

/** The router's paths, as it lists them: `/`, `/bonds/$security`. */
function pathsOf(routeTree: AnyRoute): readonly string[] {
  return Object.keys(createRouter({ routeTree }).routesByPath);
}

/** Fails a test with `lines`, one `ERROR` line each. */
function fail(lines: readonly string[]): void {
  if (lines.length > 0) {
    throw new Error(lines.join("\n"));
  }
}

/** A route's test's name: its path, and the page that stands for it when it takes a parameter. */
function testName({ route, path, from }: RouteSample): string {
  return from === undefined ? route : `${route} at ${path}, from ${from}`;
}

/** The tests of every route of `routeTree`, answered by `sources` through `api`. */
function routeTests(
  routeTree: AnyRoute,
  { sources, api }: { readonly sources: RouteSources; readonly api: MockApi },
  options: CheckRoutesOptions,
): void {
  const plans = routeSamples(pathsOf(routeTree), sources, options);
  const asked = new Set<string>();
  const counts = { opened: 0, planned: plans.filter((plan) => "path" in plan).length };
  afterAll(() => {
    warnUnasked(sources.fixtures, { asked, ...counts });
  });
  for (const plan of plans) {
    if ("reason" in plan) {
      test.skip(`${plan.route}, skipped as checkRoutes' skip says: ${plan.reason}`);
    } else if ("problem" in plan) {
      test(plan.route, () => {
        fail([plan.problem]);
      });
    } else {
      const check = {
        api,
        asked,
        path: plan.path,
        router: options.router,
        routeTree,
        signIn: options.signIn,
        sources,
      };
      test(
        testName(plan),
        async () => {
          try {
            fail(await routeProblems(check));
          } finally {
            counts.opened += 1;
          }
        },
        testMs,
      );
    }
  }
}

/** One test for every route of `routeTree`: each renders the route in BasisApp, in a Node DOM, with its requests
 * answered from the app's `fixtures/` as `vp dev`'s fixture mode answers them, then orval's generated handlers, and
 * fails with an `ERROR` line, ending with its fix, for each request nothing answers, each error the page reports to
 * telemetry, raises as a toast or writes to the console, a page that never finishes loading, and each rule of axe's it
 * breaks.
 *
 * A request answered by orval's generated handler fails its route too, with the command that writes its fixture. A
 * route with a parameter, such as `/bonds/$security`, opens at the sample `params` gives it, or else at a fixture's
 * value for it: one whose path it matches, as `GET /bonds/US91282CRF04` does, or whose operation takes a path
 * parameter of the same name. Without either it fails, with a line that says how to give one, unless `skip` names it
 * with a reason. Once every route has run, each fixture of a GET no page asked for is listed in a `WARNING` line. Call
 * it once, at the top of a test file.
 *
 * @example
 * ```ts
 * import { checkRoutes } from "@basis/ui/testing";
 *
 * import { routeTree } from "#routes.ts";
 *
 * checkRoutes(routeTree);
 * ```
 */
function checkRoutes(routeTree: AnyRoute, options: CheckRoutesOptions = {}): void {
  describe("every route, on the app's fixtures", async () => {
    const loaded = await loadSources();
    if ("missing" in loaded) {
      test("the app's fixtures", () => {
        fail([loaded.missing]);
      });
      return;
    }
    if (loaded.problems.length > 0) {
      test("the app's fixtures", () => {
        fail(loaded.problems);
      });
    }
    const api = await mockApi();
    afterAll(async () => {
      await api.close();
    });
    routeTests(routeTree, { api, sources: loaded.sources }, options);
  });
}

export { checkRoutes, routeProblems };
export type { CheckRoutesOptions, PageCheck };
