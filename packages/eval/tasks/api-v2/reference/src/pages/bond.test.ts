/* A bond's page, on the generated client's handler: its issuer and terms. Written with @basis/ui/testing. */

import { mockApi, renderApp, screen } from "@basis/ui/testing";
import { afterAll, expect, test } from "vite-plus/test";

import { getGetBondMockHandler } from "#api/mocks.ts";
import { routeTree } from "#routes.ts";

const api = await mockApi(
  getGetBondMockHandler({
    coupon_rate: 0.04125,
    cusip: "91282CJL6",
    frequency: 2,
    isin: "US91282CJL62",
    issued: "2023-11-15",
    issuer: "US Treasury",
    maturity: "2033-11-15",
    par_outstanding: 42_000_000_000,
    price: 99.5,
    sector: "Treasury",
    yield: 0.0431,
  }),
);

afterAll(async () => {
  await api.close();
});

test("a bond's page shows its issuer and its price in 32nds", async () => {
  renderApp(routeTree, "/bonds/91282CJL6");
  expect(await screen.findByRole("heading", { name: "Bond 91282CJL6" })).toBeTruthy();
  expect(await screen.findAllByText("US Treasury")).not.toHaveLength(0);
  expect(screen.getByText("99-16")).toBeTruthy();
});
