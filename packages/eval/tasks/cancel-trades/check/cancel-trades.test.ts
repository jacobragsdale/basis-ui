/* Cancelling trades on the trades page: the trades ticked, a confirmation that says how many, one request to the API
 * for each trade only once it is confirmed, the cancelled trades gone from the list, and the trade the API refuses,
 * a settled one, kept, with a message that names it and gives the API's reason. The API's reason does not name the
 * trade, so the page must. */

import { renderApp, screen, userEvent, waitFor, within } from "@basis/ui/testing";
import { http, HttpResponse } from "msw";
import { afterAll, afterEach, describe, expect, test } from "vite-plus/test";

import { routeTree } from "#routes.ts";

import {
  checkApi,
  confirmDialog,
  messageNames,
  openDialog,
  openFromSidebar,
  patience,
  rowsWith,
} from "./check-helpers.ts";

const trades = [
  { cusip: "91282CJL6", desk: "Rates", issuer: "Aurora Treasury", side: "Buy", trade_id: 3001 },
  { cusip: "037833DX5", desk: "Credit", issuer: "Birchwood Inc", side: "Sell", trade_id: 3002 },
  { cusip: "64971XQM3", desk: "Munis", issuer: "Cedar County", side: "Buy", trade_id: 3003 },
  { cusip: "3135G0X24", desk: "Agency", issuer: "Dunmore Mortgage", side: "Sell", trade_id: 3004 },
].map((trade, index) => ({
  ...trade,
  counterparty: "Northwind Securities",
  face: (index + 1) * 5_000_000,
  price: 99.5,
  status: trade.trade_id === 3002 ? "Settled" : "Booked",
  trade_date: `2026-12-0${String(index + 1)}`,
}));

/** Why the API refuses 3002, in words that do not name it. */
const refusal = "It settled on 2026-12-03, and a settled trade cannot be cancelled.";
const cancelled = new Set<number>();

const api = await checkApi(
  http.get("*/trades", () =>
    HttpResponse.json(trades.filter((trade) => !cancelled.has(trade.trade_id))),
  ),
  http.post("*/trades/:tradeId/cancel", ({ params }) => {
    const trade = trades.find((each) => String(each.trade_id) === params["tradeId"]);
    if (trade === undefined || trade.status === "Settled") {
      return HttpResponse.json(
        {
          detail: trade === undefined ? "No trade has that id." : refusal,
          status: trade === undefined ? 404 : 409,
          title: trade === undefined ? "No such trade" : "The trade cannot be cancelled",
          type: trade === undefined ? "unknown-trade" : "trade-not-cancellable",
        },
        {
          headers: { "content-type": "application/problem+json" },
          status: trade === undefined ? 404 : 409,
        },
      );
    }
    cancelled.add(trade.trade_id);
    return HttpResponse.json({ ...trade, status: "Cancelled" });
  }),
);

afterEach(() => {
  api.reset();
  cancelled.clear();
});

afterAll(async () => {
  await api.close();
});

/** The ids of the trades the app has asked the API to cancel. */
function cancelsSent(): readonly string[] {
  return api.requests
    .filter((request) => request.method === "POST" && request.path.endsWith("/cancel"))
    .map((request) => request.path.split("/").at(-2) ?? "")
    .toSorted();
}

async function openTrades(): Promise<void> {
  renderApp(routeTree, "/");
  await openFromSidebar(/^trades$/iu);
  await waitFor(() => {
    expect(rowsWith("Dunmore Mortgage")).toHaveLength(1);
  }, patience);
}

/** Ticks the trades of `issuers`, each by the checkbox in its row. */
async function tick(issuers: readonly string[]): Promise<void> {
  const user = userEvent.setup();
  for (const issuer of issuers) {
    const [row] = rowsWith(issuer);
    if (row === undefined) {
      throw new Error(`No row shows ${issuer}.`);
    }
    await user.click(within(row).getByRole("checkbox"));
  }
}

/** Presses the page's button that cancels the trades ticked, and gives the dialog it opens. */
async function askToCancel(): Promise<HTMLElement> {
  const user = userEvent.setup();
  const button = await waitFor(() => {
    const found = screen
      .getAllByRole("button", { name: /cancel/iu })
      .find((each) => each.closest("[role=dialog], [role=alertdialog]") === null);
    if (found === undefined) {
      throw new Error("No button outside a dialog cancels the trades ticked.");
    }
    return found;
  }, patience);
  await user.click(button);
  return waitFor(() => {
    const dialog = openDialog();
    if (dialog === null) {
      throw new Error("Cancelling opened no confirmation.");
    }
    return dialog;
  }, patience);
}

describe("cancelling trades", () => {
  test("cancels the trades ticked once confirmed, and keeps the one the API refuses, saying which and why", async () => {
    await openTrades();
    await tick(["Aurora Treasury", "Birchwood Inc", "Cedar County"]);
    const dialog = await askToCancel();
    expect(dialog.textContent ?? "", "the confirmation says how many").toMatch(/\b3\b|\bthree\b/iu);
    expect(cancelsSent(), "nothing is cancelled before the trader confirms").toEqual([]);
    await confirmDialog(dialog, /cancel|confirm|yes|ok|continue/iu);
    await waitFor(() => {
      expect(cancelsSent()).toEqual(["3001", "3002", "3003"]);
    }, patience);
    await waitFor(() => {
      expect(rowsWith("Aurora Treasury"), "a cancelled trade is still listed").toHaveLength(0);
      expect(rowsWith("Cedar County"), "a cancelled trade is still listed").toHaveLength(0);
    }, patience);
    expect(rowsWith("Birchwood Inc"), "the settled trade stays listed").toHaveLength(1);
    expect(rowsWith("Dunmore Mortgage"), "a trade not ticked stays listed").toHaveLength(1);
    await waitFor(() => {
      expect(
        messageNames("settled on 2026-12-03", ["3002", "037833DX5", "Birchwood Inc"]),
        "a message gives the API's reason and names the trade it refused",
      ).toBe(true);
    }, patience);
  });

  test("cancels nothing when the trader backs out of the confirmation", async () => {
    await openTrades();
    await tick(["Dunmore Mortgage"]);
    const dialog = await askToCancel();
    expect(dialog.textContent ?? "", "the confirmation says how many").toMatch(/\b1\b|\bone\b/iu);
    await userEvent.setup().keyboard("{Escape}");
    await waitFor(() => {
      expect(openDialog()).toBeNull();
    }, patience);
    expect(cancelsSent()).toEqual([]);
    expect(rowsWith("Dunmore Mortgage")).toHaveLength(1);
  });
});
