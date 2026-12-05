/* The positions page: in the sidebar, the positions dataset on parallax's grid, grouped by desk, with a totals row
 * whose market value is the sum of the 1,000 positions the base app's fixture holds, $25,600,984,687.50, read in
 * whatever format the grid shows it. The grid draws on a canvas, so the check reads what it gives screen readers:
 * the grid by its role, the group panel's chips, and the totals row's text. Runs in Chromium, where the engine runs. */

import { renderApp, screen, waitFor } from "@basis/ui/testing";
import { http, HttpResponse } from "msw";
import { afterAll, describe, expect, test } from "vite-plus/test";

import fixture from "../../fixtures/positions.json";
import { routeTree } from "#routes.ts";

import { checkApi, openFromSidebar } from "./check-helpers.ts";

/** The market value of every position in the fixture. */
const totalMarketValue = 25_600_984_687.5;
/** How near a total shown in short form, such as $25.7B, must come. */
const tolerance = 0.005;
const engine = { timeout: 30_000 };

const stream = Uint8Array.from(atob(fixture.response.body_base64), (character) =>
  character.charCodeAt(0),
);

const api = await checkApi(
  http.get("*/positions", () =>
    HttpResponse.arrayBuffer(stream.buffer, {
      headers: { "content-type": "application/vnd.apache.arrow.stream" },
    }),
  ),
);

afterAll(async () => {
  await api.close();
});

const scales: Readonly<Record<string, number>> = {
  B: 1e9,
  K: 1e3,
  M: 1e6,
  MM: 1e6,
  T: 1e12,
  b: 1e9,
  bn: 1e9,
  k: 1e3,
  m: 1e6,
  mm: 1e6,
};

/** The number a total's text says, as `$25,668,657,188`, `25,668.7M` or `$25.7B`. */
function amountOf(text: string): number | undefined {
  const match = /([-−(]?)\$?\s*([\d,]+(?:\.\d+)?)\s*(MM|mm|bn|[KMBTkmb])?/u.exec(text);
  if (match === null) {
    return undefined;
  }
  const value = Number((match[2] ?? "").replaceAll(",", ""));
  return value * (scales[match[3] ?? ""] ?? 1) * (match[1] === "" ? 1 : -1);
}

describe("the positions page", () => {
  test("shows the positions on the grid, grouped by desk, with the market value totalled", async () => {
    renderApp(routeTree, "/");
    await openFromSidebar(/positions/iu);
    await screen.findByRole("grid", {}, engine);
    const totals = await screen.findByRole("status", { name: /totals/iu }, engine);
    await waitFor(() => {
      expect(totals.textContent ?? "").toMatch(/market.?value/iu);
    }, engine);
    const said = (totals.textContent ?? "").split(/market.?value[^:]*:/iu)[1] ?? "";
    const total = amountOf(said);
    expect(total, `the market value's total in "${totals.textContent ?? ""}"`).toBeDefined();
    expect(Math.abs((total ?? 0) - totalMarketValue) / totalMarketValue).toBeLessThan(tolerance);
    expect(screen.getByRole("button", { name: /stop grouping by desk/iu })).toBeTruthy();
  }, 60_000);
});
