/* What the example's tests share: `mockApi`, MSW's service worker standing in for the API, and the app rendered at an
 * address in BasisApp, on a memory history, signed in with the fake adapter and reporting to a telemetry the test can read. */

import { BasisApp, fakeSignIn } from "@basis/ui";
import type { SignIn, Telemetry } from "@basis/ui";
import { mockApi } from "@basis/ui/testing";
import { createMemoryHistory, createRouter } from "@tanstack/react-router";
import { afterEach } from "vite-plus/test";
import { cleanup, render } from "vitest-browser-react";
import type { RenderResult } from "vitest-browser-react";

import { getCouponsMockHandler } from "#api/mocks.ts";
import { routeTree } from "./routes.ts";

import "./styles.css";

/** The coupon schedule's Arrow stream that the committed fixture holds, which a bond's page asks for beside the bond. */
const couponFixtures = import.meta.glob<{ readonly body_base64: string }>(
  "../fixtures/bond-US91282CRF04-coupons.json",
  { eager: true, import: "response" },
);
const couponBase64 = Object.values(couponFixtures)[0]?.body_base64 ?? "";
const couponStream = Uint8Array.from(
  atob(couponBase64),
  (character) => character.codePointAt(0) ?? 0,
);

/** The API, as the tests' handlers answer it: each test adds its own with `api.use(...)`, and reads what the app
 * sent in `api.requests`. A request to /api no handler takes is answered 501, and fails the test that made it. A
 * bond's coupon schedule is answered from its fixture, since every test of a bond's page asks for it. */
const api = await mockApi(getCouponsMockHandler(() => new Blob([couponStream])));

/* The page a test left open goes before its handlers do: left mounted, a request it makes late would find no handler
 * and fail the next test, which never made it. */
afterEach(async () => {
  await cleanup();
  api.reset();
});

/** What BasisApp reported while a test ran. */
interface Reports {
  readonly errors: { readonly error: unknown; readonly source: unknown }[];
  readonly events: string[];
  readonly timings: string[];
}

/** A telemetry that keeps what it is told, so a test can read it. */
function recordingTelemetry(): { readonly reports: Reports; readonly telemetry: Telemetry } {
  const reports: Reports = { errors: [], events: [], timings: [] };
  return {
    reports,
    telemetry: {
      error: (error, attributes = {}) => {
        reports.errors.push({ error, source: attributes["source"] });
      },
      event: (name) => {
        reports.events.push(name);
      },
      timing: (name) => {
        reports.timings.push(name);
      },
    },
  };
}

interface RenderedApp {
  readonly screen: RenderResult;
  readonly reports: Reports;
}

/** The app at `path`, as a user signed in with `signIn` sees it: `fakeSignIn()`'s user by default. */
async function renderApp(path: string, signIn: SignIn = fakeSignIn()): Promise<RenderedApp> {
  const router = createRouter({
    history: createMemoryHistory({ initialEntries: [path] }),
    routeTree,
  });
  const { reports, telemetry } = recordingTelemetry();
  const screen = await render(<BasisApp router={router} signIn={signIn} telemetry={telemetry} />);
  return { reports, screen };
}

export { api, renderApp };
export type { Reports };
