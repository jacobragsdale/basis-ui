/* The trades page: in the sidebar, every trade the API answers in named columns, the face as an amount, and a filter
 * by desk and one by side that each narrow the rows. */

import { renderApp, screen } from "@basis/ui/testing";
import { http, HttpResponse } from "msw";
import { afterAll, describe, expect, test } from "vite-plus/test";

import { routeTree } from "#routes.ts";

import { checkApi, choose, columnHeaders, openFromSidebar, patience } from "./check-helpers.ts";

const trades = [
  { desk: "Rates", issuer: "US Treasury", side: "Buy", trade_id: 2001 },
  { desk: "Credit", issuer: "Apple Inc", side: "Sell", trade_id: 2002 },
  { desk: "Munis", issuer: "New York City", side: "Buy", trade_id: 2003 },
  { desk: "Agency", issuer: "Fannie Mae", side: "Sell", trade_id: 2004 },
  { desk: "Rates", issuer: "Tennessee Valley Authority", side: "Sell", trade_id: 2005 },
  { desk: "Credit", issuer: "JPMorgan Chase", side: "Buy", trade_id: 2006 },
].map((trade, index) => ({
  ...trade,
  counterparty: "Northwind Securities",
  cusip:
    ["91282CJL6", "037833DX5", "64971XQM3", "3135G0X24", "880591EZ1", "46647PCH7"][index] ??
    "91282CJL6",
  face: (index + 1) * 12_500_000,
  price: 99.5,
  status: "Booked",
  trade_date: `2026-12-0${String(index + 1)}`,
}));

const api = await checkApi(http.get("*/trades", () => HttpResponse.json(trades)));

afterAll(async () => {
  await api.close();
});

/** Waits until exactly the trades of `shown` are on the page, by their issuers. */
async function expectIssuers(shown: readonly string[]): Promise<void> {
  await screen.findByText(shown[0] ?? "", {}, patience);
  for (const trade of trades) {
    const present = screen.queryAllByText(trade.issuer).length > 0;
    expect(
      present,
      `${trade.issuer} ${shown.includes(trade.issuer) ? "is missing" : "is still shown"}`,
    ).toBe(shown.includes(trade.issuer));
  }
}

async function openTrades(): Promise<void> {
  renderApp(routeTree, "/");
  await openFromSidebar(/^trades$/iu);
  await screen.findByRole("heading", { level: 1, name: /trades/iu }, patience);
}

describe("the trades page", () => {
  test("opens from the sidebar and lists every trade", async () => {
    await openTrades();
    await expectIssuers(trades.map((trade) => trade.issuer));
  });

  test("names its columns, and shows the face as an amount", async () => {
    await openTrades();
    await screen.findByText("US Treasury", {}, patience);
    const headers = columnHeaders();
    for (const name of [/date/iu, /desk/iu, /side/iu, /cusip/iu, /issuer/iu, /face/iu, /price/iu]) {
      expect(
        headers.some((header) => name.test(header)),
        `a column named ${String(name)}`,
      ).toBe(true);
    }
    expect(screen.getAllByText(/\$?75,000,000(\.00)?/u).length).toBeGreaterThan(0);
  });

  test("narrows the rows to one desk", async () => {
    await openTrades();
    await screen.findByText("US Treasury", {}, patience);
    await choose(/desk/iu, "Rates");
    await expect.poll(() => screen.queryAllByText("Apple Inc").length, patience).toBe(0);
    await expectIssuers(["US Treasury", "Tennessee Valley Authority"]);
  });

  test("narrows the rows to one side", async () => {
    await openTrades();
    await screen.findByText("US Treasury", {}, patience);
    await choose(/side/iu, "Sell");
    await expect.poll(() => screen.queryAllByText("US Treasury").length, patience).toBe(0);
    await expectIssuers(["Apple Inc", "Fannie Mae", "Tennessee Valley Authority"]);
  });
});
