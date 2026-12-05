/* The bonds page, on the generated client's handler. Written with @basis/ui/testing, so it runs in Chromium and in a
 * Node DOM. */

import { mockApi, renderApp, screen } from "@basis/ui/testing";
import { afterAll, expect, test } from "vite-plus/test";

import { getListBondsMockHandler } from "#api/mocks.ts";
import { routeTree } from "#routes.ts";

const api = await mockApi(
  getListBondsMockHandler([
    {
      coupon: 0.04125,
      currency: "USD",
      cusip: "91282CJL6",
      issuer: "US Treasury",
      maturity: "2033-11-15",
      price: 99.515625,
      price_change: -0.25,
      sector: "Treasury",
    },
  ]),
);

afterAll(async () => {
  await api.close();
});

test("the bonds page lists each bond, its coupon and price by their formats", async () => {
  renderApp(routeTree, "/bonds");
  expect(await screen.findByRole("cell", { name: "91282CJL6" })).toBeTruthy();
  expect(screen.getByRole("cell", { name: "4.125%" })).toBeTruthy();
  expect(screen.getByRole("cell", { name: "99-16+" })).toBeTruthy();
});
