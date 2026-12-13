/* `@basis/ui/testing`: the test helpers an app's tests are written with, so one test runs both in Chromium and in a Node DOM, on a
 * laptop with no browser (docs/design/scope.md, Consumers). It is Testing Library's API, `renderApp` for the app at an
 * address, `mockApi` for the API, `fixtureBody` for a committed fixture's body, such as an Arrow dataset's, to answer
 * it with, `workbookFile` for an Excel workbook an import reads, `checkRoutes` for every route on the app's fixtures
 * at once, `expectAccessible` for axe's check of what a test rendered, and `syntheticDirectory` with
 * `simulatedTokenEndpoint` for simulated Windows sign-in tests (no production bundle holds them). A test that needs a real browser, for
 * layout, focus or pixels, is named `*.browser.test.ts`, or `*.browser.test.tsx` when it holds JSX, and may use Vitest's
 * browser API instead; the preset's lint keeps that API out of every other test, and `basisTest({ browser: false })`
 * runs every test but those. */

import { cleanup, configure, render } from "@testing-library/react";
import type { RenderResult } from "@testing-library/react";
import type { AnyRoute } from "@tanstack/react-router";
import { createElement } from "react";
import { afterEach } from "vite-plus/test";

import { BasisApp } from "#shell/basis-app.tsx";
import { createQueryClient } from "#shell/query-client.ts";
import type { SignIn } from "#shell/sign-in.ts";
import { anonymousSignIn } from "#shell/sign-in.ts";
import type { Telemetry } from "#shell/telemetry.ts";

import { testRouter } from "./test-router.ts";
import type { TestRouterOptions } from "./test-router.ts";

// Testing Library unmounts what a test rendered after it, as Vitest runs without globals.
afterEach(() => {
  cleanup();
});

/** What BasisApp reported while a test ran. */
interface AppReports {
  readonly errors: { readonly error: unknown; readonly source: unknown }[];
  readonly events: string[];
  readonly timings: string[];
}

/** A telemetry that keeps what it is told, so a test can read it. */
function recordingTelemetry(): { readonly reports: AppReports; readonly telemetry: Telemetry } {
  const reports: AppReports = { errors: [], events: [], timings: [] };
  const telemetry: Telemetry = {
    error: (error, attributes = {}) => {
      reports.errors.push({ error, source: attributes["source"] });
    },
    event: (name) => {
      reports.events.push(name);
    },
    timing: (name) => {
      reports.timings.push(name);
    },
  };
  return { reports, telemetry };
}

interface RenderAppOptions {
  /** The sign-in adapter: `anonymousSignIn()` unless set, or `fakeSignIn()` for a signed-in user. */
  readonly signIn?: SignIn;
  /** The app's own router options, as its `router.ts` gives `createRouter`, but the route tree and the history: its
   * `context`, `basepath` or search serializer. A function of the query client BasisApp holds makes them for a context
   * that carries it: `(queryClient) => ({ context: { queryClient } })`. */
  readonly router?: TestRouterOptions;
}

/** How long `findBy...` and `waitFor` wait, in milliseconds. Testing Library's own second is too short for a page's
 * first render on a loaded build agent or a Citrix desktop, where a route's module, its loader and its first request
 * take longer, and a test that passes on a fast machine failed there. A test that expects nothing to appear asks with
 * `queryBy...` and waits for nothing. */
const findTimeout = 3000;

configure({ asyncUtilTimeout: findTimeout });

interface RenderedApp extends RenderResult {
  readonly reports: AppReports;
}

/** The app's routes at `path`, in BasisApp, on a memory history, as a user signed in with `signIn` sees them, the
 * router made with the app's own `router` options. Find what it shows with `screen`, and wait for data with
 * `await screen.findByText(...)`; `reports` holds what the app reported, such as its errors.
 * @use For a test of a page, at its address, with `mockApi` answering its requests. A component alone takes `render`.
 * @see mockApi, checkRoutes
 * @example
 * ```ts
 * import { fakeSignIn } from "@basis/ui";
 * import { renderApp, screen, userEvent, within } from "@basis/ui/testing";
 * import { expect, test } from "vite-plus/test";
 *
 * import { routeTree } from "#routes.ts";
 *
 * test("a trader ticks a trade and cancels it", async () => {
 *   renderApp(routeTree, "/trades?desk=Rates", { signIn: fakeSignIn() });
 *   const table = await screen.findByRole("table", { name: "Trades" });
 *   // A DataTable names each row's checkbox after its rowLabel: vp run docs DataTable lists the names.
 *   await userEvent.click(within(table).getByRole("checkbox", { name: "Select 1001" }));
 *   await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
 *   expect(await screen.findByText("1 of 8 selected")).toBeTruthy();
 * });
 * ``` */
function renderApp(
  routeTree: AnyRoute,
  path: string,
  { signIn = anonymousSignIn(), router: routerOptions }: RenderAppOptions = {},
): RenderedApp {
  const queryClient = createQueryClient();
  const router = testRouter({ options: routerOptions, path, queryClient, routeTree });
  const { reports, telemetry } = recordingTelemetry();
  const rendered = render(createElement(BasisApp, { queryClient, router, signIn, telemetry }));
  return { ...rendered, reports };
}

export { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
export { default as userEvent } from "@testing-library/user-event";
export { checkRoutes, type CheckRoutesOptions } from "./check-routes.ts";
export { expectAccessible } from "./axe.ts";
export { fixtureBody } from "./fixture-body.ts";
export { mockApi, type MockApi } from "./mock-api.ts";
export type { RouteParams } from "./route-samples.ts";
export type { AppRouterOptions, TestRouterOptions } from "./test-router.ts";
export { renderApp };
export {
  simulatedTokenEndpoint,
  type SimulatedTokenCall,
  type SimulatedTokenEndpoint,
  type SimulatedTokenEndpointOptions,
} from "./simulated-token-endpoint.ts";
export {
  syntheticDirectory,
  type DirectoryGroup,
  type DirectoryGroupKind,
  type DirectoryPerson,
  type SyntheticDirectory,
  type SyntheticDirectoryEdgeUsers,
  type SyntheticDirectoryOptions,
} from "./synthetic-directory.ts";
export { workbookFile, type WorkbookCell, type WorkbookFileOptions } from "./workbook-file.ts";
export type { AppReports, RenderAppOptions, RenderedApp };
