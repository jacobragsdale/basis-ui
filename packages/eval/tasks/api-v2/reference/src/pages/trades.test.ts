/* The trades page, on the generated client's handler: each trade with its face in dollars and its status, and which
 * of the trades the page shows. Written with @basis/ui/testing. */

import { mockApi, renderApp, screen } from "@basis/ui/testing";
import { afterAll, expect, test } from "vite-plus/test";

import type { Trade } from "#api/client.ts";
import { getListTradesMockHandler } from "#api/mocks.ts";
import { routeTree } from "#routes.ts";

const api = await mockApi(
  getListTradesMockHandler({
    items: Array.from({ length: 60 }, (_unused, index): Trade => ({
      counterparty: "Northwind Securities",
      cusip: "91282CJL6",
      desk: "Rates",
      face: 25_000_000,
      issuer: index === 0 ? "US Treasury" : "Fannie Mae",
      price: 99.5,
      side: "Buy",
      status: "Pending",
      trade_date: "2026-12-01",
      trade_id: 1001 + index,
    })).slice(0, 50),
    page: 1,
    page_size: 50,
    total: 60,
  }),
);

afterAll(async () => {
  await api.close();
});

test("the trades page lists a page of trades, each with its face in dollars and its status", async () => {
  renderApp(routeTree, "/trades");
  expect(await screen.findByRole("cell", { name: "US Treasury" })).toBeTruthy();
  expect(screen.getAllByRole("cell", { name: "$25,000,000" })).toHaveLength(50);
  expect(screen.getAllByText("Pending")).not.toHaveLength(0);
  expect(screen.getByText("Trades 1–50 of 60")).toBeTruthy();
});
