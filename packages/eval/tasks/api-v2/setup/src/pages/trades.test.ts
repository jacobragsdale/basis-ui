/* The trades page, on the generated client's handler: each trade with its face in dollars and its status. Written
 * with @basis/ui/testing. */

import { mockApi, renderApp, screen } from "@basis/ui/testing";
import { afterAll, expect, test } from "vite-plus/test";

import { getListTradesMockHandler } from "#api/mocks.ts";
import { routeTree } from "#routes.ts";

const api = await mockApi(
  getListTradesMockHandler([
    {
      counterparty: "Northwind Securities",
      cusip: "91282CJL6",
      desk: "Rates",
      face: 25_000_000,
      issuer: "US Treasury",
      price: 99.5,
      side: "Buy",
      status: "Booked",
      trade_date: "2026-12-01",
      trade_id: 1001,
    },
  ]),
);

afterAll(async () => {
  await api.close();
});

test("the trades page lists each trade with its face in dollars and its status", async () => {
  renderApp(routeTree, "/trades");
  expect(await screen.findByRole("cell", { name: "US Treasury" })).toBeTruthy();
  expect(screen.getByRole("cell", { name: "$25,000,000" })).toBeTruthy();
  expect(screen.getByText("Booked")).toBeTruthy();
});
