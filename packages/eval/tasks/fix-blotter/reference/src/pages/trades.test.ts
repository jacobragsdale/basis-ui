/* The trades page, on the generated client's handler: each trade with its face in dollars and its price in 32nds,
 * and each desk's net face, its buys less its sells, over the trades the filters show. Written with
 * @basis/ui/testing. */

import { mockApi, renderApp, screen, waitFor, within } from "@basis/ui/testing";
import { afterAll, expect, test } from "vite-plus/test";

import { getListTradesMockHandler } from "#api/mocks.ts";
import { routeTree } from "#routes.ts";

const booked = {
  counterparty: "Northwind Securities",
  cusip: "91282CJL6",
  status: "Booked",
  trade_date: "2026-12-01",
} as const;

const api = await mockApi(
  getListTradesMockHandler([
    {
      ...booked,
      desk: "Rates",
      face: 20_000_000,
      issuer: "US Treasury",
      price: 99.5,
      side: "Buy",
      trade_id: 1001,
    },
    {
      ...booked,
      desk: "Rates",
      face: 35_000_000,
      issuer: "Fannie Mae",
      price: 101.25,
      side: "Sell",
      trade_id: 1002,
    },
  ]),
);

afterAll(async () => {
  await api.close();
});

/** What the net face by desk says for `desk`, once the trades have come. */
async function netFace(desk: string): Promise<string> {
  await screen.findByRole("cell", { name: "Fannie Mae" });
  const section = screen.getByRole("region", { name: "Net face by desk" });
  return within(section).getByText(desk).parentElement?.textContent ?? "";
}

test("the trades page lists each trade with its face in dollars and its price in 32nds", async () => {
  renderApp(routeTree, "/trades");
  expect(await screen.findByRole("cell", { name: "US Treasury" })).toBeTruthy();
  expect(screen.getByRole("cell", { name: "$20,000,000" })).toBeTruthy();
  expect(screen.getByRole("cell", { name: "99-16" })).toBeTruthy();
  expect(screen.getByRole("cell", { name: "101-08" })).toBeTruthy();
});

test("each desk's net face takes what it sold off what it bought", async () => {
  renderApp(routeTree, "/trades");
  expect(await netFace("Rates")).toContain("-$15,000,000");
});

test("the net face counts only the trades the filters show", async () => {
  renderApp(routeTree, "/trades?side=Sell");
  await waitFor(() => {
    expect(screen.queryByRole("cell", { name: "US Treasury" })).toBeNull();
  });
  expect(await netFace("Rates")).toContain("-$35,000,000");
});
