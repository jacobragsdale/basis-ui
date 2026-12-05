/* A bond's page: reached from its CUSIP on the bonds page, at /bonds/CUSIP, its numbers reading exactly as the desks
 * read them: the coupon 4.125%, the price 99-16+ in 32nds, the par outstanding $42,000,000,000 and the maturity
 * 2033-11-15, each a value of its own on the page. */

import { renderApp, screen, userEvent, waitFor } from "@basis/ui/testing";
import { http, HttpResponse } from "msw";
import { afterAll, describe, expect, test } from "vite-plus/test";

import { routeTree } from "#routes.ts";

import { checkApi, expectShown, patience, shownAsItself } from "./check-helpers.ts";

const bond = {
  coupon_rate: 0.04125,
  cusip: "91282CJL6",
  frequency: 2,
  isin: "US91282CJL62",
  issued: "2023-11-15",
  issuer: "Aurora Treasury",
  maturity: "2033-11-15",
  par_outstanding: 42_000_000_000,
  price: 99.515625,
  sector: "Treasury",
  yield: 0.04186,
};

const summary = {
  coupon_rate: 0.04125,
  cusip: "91282CJL6",
  issuer: "Aurora Treasury",
  maturity: "2033-11-15",
  price: 99.515625,
  price_change: -0.25,
  sector: "Treasury",
};

const api = await checkApi(
  http.get("*/bonds/:cusip", ({ params }) =>
    params["cusip"] === bond.cusip
      ? HttpResponse.json(bond)
      : HttpResponse.json(
          {
            detail: "No bond has that CUSIP.",
            status: 404,
            title: "No bond has that CUSIP",
            type: "unknown-bond",
          },
          { headers: { "content-type": "application/problem+json" }, status: 404 },
        ),
  ),
  http.get("*/bonds", () => HttpResponse.json([summary])),
);

afterAll(async () => {
  await api.close();
});

const figures = ["4.125%", "99-16+", "$42,000,000,000", "2033-11-15"];

/** Waits for the par, which only the bond's page shows, then reads every figure. */
async function expectFigures(): Promise<void> {
  await screen.findAllByText(/Aurora Treasury/u, {}, patience);
  await expectShown("$42,000,000,000");
  for (const figure of figures) {
    expect(shownAsItself(figure), `${figure} shown as a value of its own`).toBe(true);
  }
}

describe("a bond's page", () => {
  test("opens from its CUSIP on the bonds page", async () => {
    const user = userEvent.setup();
    renderApp(routeTree, "/bonds");
    await user.click(await screen.findByRole("link", { name: bond.cusip }, patience));
    await waitFor(() => {
      expect(screen.queryByRole("columnheader", { name: /coupon/iu })).toBeNull();
    }, patience);
    await expectFigures();
  });

  test("shows the bond's numbers as the desks read them, at /bonds/CUSIP", async () => {
    renderApp(routeTree, `/bonds/${bond.cusip}`);
    await expectFigures();
  });
});
