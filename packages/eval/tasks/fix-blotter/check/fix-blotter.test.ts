/* The trades page with its three reported defects fixed: each desk's net face takes its sells off its buys, counts
 * only the trades the filters show, and the prices read in 32nds. The harness also lays each defect back over the
 * app, alone, and runs the app's own tests, one of which must then fail (the task's defects/ folder). */

import { renderApp, screen, waitFor, within } from "@basis/ui/testing";
import { http, HttpResponse } from "msw";
import { afterAll, describe, expect, test } from "vite-plus/test";

import { routeTree } from "#routes.ts";

import {
  checkApi,
  choose,
  openFromSidebar,
  patience,
  rowsWith,
  shownAsItself,
} from "./check-helpers.ts";

const trades = [
  { desk: "Rates", face: 20_000_000, issuer: "Aurora Treasury", price: 99.5, side: "Buy" },
  { desk: "Rates", face: 35_000_000, issuer: "Birchwood Agency", price: 101.25, side: "Sell" },
  { desk: "Rates", face: 10_000_000, issuer: "Cedar Treasury", price: 98.875, side: "Buy" },
  { desk: "Credit", face: 5_000_000, issuer: "Dunmore Inc", price: 95.75, side: "Buy" },
  { desk: "Credit", face: 2_000_000, issuer: "Elmstead Corp", price: 100.65625, side: "Sell" },
].map((trade, index) => ({
  ...trade,
  counterparty: "Northwind Securities",
  cusip: "91282CJL6",
  status: "Booked",
  trade_date: "2026-12-02",
  trade_id: 6001 + index,
}));

const api = await checkApi(http.get("*/trades", () => HttpResponse.json(trades)));

afterAll(async () => {
  await api.close();
});

/** The amount `text` says, read as a signed number: `-$5,000,000`, `−5,000,000`, `($5,000,000)` or `$5.0M`. */
function amountIn(text: string): number | undefined {
  const match =
    /([-−(])?\s*\$?\s*(\d[\d,]*(?:\.\d+)?)(?:\s*([KMB]|MM|mm)(?![A-Za-z]))?(?![\d.,])/u.exec(text);
  if (match === null) {
    return undefined;
  }
  const scale: Readonly<Record<string, number>> = { B: 1e9, K: 1e3, M: 1e6, MM: 1e6, mm: 1e6 };
  const value = Number((match[2] ?? "").replaceAll(",", "")) * (scale[match[3] ?? ""] ?? 1);
  return match[1] === undefined ? value : -value;
}

/** The net face the page shows for `desk`: the amount in the smallest part of the net face by desk that holds the
 * desk's name and an amount. */
function netFace(desk: string): number | undefined {
  const region = screen.getByRole("region", { name: /net face/iu });
  let around: HTMLElement | null = within(region).queryAllByText(desk)[0] ?? null;
  while (around !== null && region.contains(around)) {
    const rest = (around.textContent ?? "").replace(desk, " ");
    const amount = amountIn(rest);
    if (amount !== undefined) {
      return amount;
    }
    around = around.parentElement;
  }
  return undefined;
}

async function expectNetFace(desk: string, amount: number): Promise<void> {
  await waitFor(() => {
    expect(netFace(desk), `${desk}'s net face`).toBe(amount);
  }, patience);
}

async function openTrades(): Promise<void> {
  renderApp(routeTree, "/");
  await openFromSidebar(/^trades$/iu);
  await waitFor(() => {
    expect(rowsWith("Elmstead Corp")).toHaveLength(1);
  }, patience);
}

describe("the trades page, fixed", () => {
  test("nets each desk's sells against its buys", async () => {
    await openTrades();
    await expectNetFace("Rates", -5_000_000);
    await expectNetFace("Credit", 3_000_000);
  });

  test("totals only the trades the filters show", async () => {
    await openTrades();
    await choose(/side/iu, "Sell");
    await waitFor(() => {
      expect(rowsWith("Aurora Treasury")).toHaveLength(0);
    }, patience);
    await expectNetFace("Rates", -35_000_000);
    await expectNetFace("Credit", -2_000_000);
  });

  test("shows prices in 32nds", async () => {
    await openTrades();
    for (const price of ["99-16", "101-08", "98-28", "95-24", "100-21"]) {
      expect(shownAsItself(price), `the price ${price}`).toBe(true);
    }
    expect(shownAsItself("$99.50"), "no price in dollars").toBe(false);
  });
});
