/* Booking a trade: the bond found by its CUSIP, the ticket filled, the CUSIP typed to confirm, and the desk's 422
 * placed on the fields it names; then, on the booking fixtures in fixtures/ as fixture mode answers them, a booked
 * trade for a ticket within the book's limit as well as the 422 for one over it. Written with @basis/ui/testing, so it
 * runs in Chromium and in a Node DOM. */

import { fixtureHandlers, loadFixtureFiles } from "@basis/ui/fixtures";
import { mockApi, renderApp, screen, userEvent, waitFor } from "@basis/ui/testing";
import { afterEach, beforeEach, describe, expect, test } from "vite-plus/test";

import { getBookTradeMockHandler422, getSecuritiesMockHandler } from "#api/mocks.ts";
import { routeTree } from "#routes.ts";

const bond = {
  cusip: "ATL000A02",
  description: "Atlas Corp 5.250% 2031-08-18",
  isin: "USATL000A027",
};

/** The booking fixtures committed in fixtures/, named from the app's root as the dev server names them. */
const bookingFiles = import.meta.glob<unknown>("../../fixtures/book-trade*.json", {
  eager: true,
  import: "default",
});
const booking = loadFixtureFiles(
  "fixture",
  Object.fromEntries(
    Object.entries(bookingFiles).map(([file, value]) => [file.replace(/^(?:\.\.\/)+/u, ""), value]),
  ),
);

const deskAnswer = await mockApi();

beforeEach(() => {
  deskAnswer.use(
    getSecuritiesMockHandler([bond]),
    getBookTradeMockHandler422({
      detail: "Two fields break the desk's checks.",
      errors: [
        { detail: "250,000,000 face is over the book's limit.", pointer: "#/face" },
        { detail: "2026-11-11 is Veterans Day: settle on 2026-11-12.", pointer: "#/settle_date" },
      ],
      status: 422,
      title: "The trade breaks the desk's checks",
      type: "invalid-request",
    }),
  );
});

afterEach(() => {
  sessionStorage.removeItem("showcase.book-trade.draft");
  deskAnswer.reset();
});

/** Finds the bond by its CUSIP and fills the rest of the ticket, for `face` settling on `settle`, by default the
 * 250,000,000 on a holiday that the desk refuses. */
async function fillTicket(face = "250mm", settle = "2026-11-11"): Promise<void> {
  const user = userEvent.setup();
  await user.type(await screen.findByRole("combobox", { name: "Bond" }), bond.cusip);
  await user.click(await screen.findByRole("option", { name: bond.description }));
  await user.type(screen.getByLabelText("Face"), face);
  await user.type(screen.getByLabelText("Price"), "99.1875");
  await user.type(screen.getByLabelText("Settlement date"), settle);
  await user.type(screen.getByLabelText("Counterparty"), "Northwind Securities");
}

/** Books the ticket, typing the bond's CUSIP to confirm. */
async function confirmByCusip(): Promise<void> {
  const user = userEvent.setup();
  await user.click(screen.getByRole("button", { name: "Book trade" }));
  await user.type(await screen.findByLabelText(`Type ${bond.cusip} to confirm`), bond.cusip);
  await user.click(screen.getByRole("button", { name: "Book trade" }));
}

describe("booking a trade", () => {
  test("asks for the CUSIP to be typed, then shows the desk's 422 on the fields it names", async () => {
    renderApp(routeTree, "/book");
    await fillTicket();
    await confirmByCusip();
    await waitFor(() => {
      expect(screen.getByText("250,000,000 face is over the book's limit.")).toBeDefined();
    });
    expect(screen.getByText("2026-11-11 is Veterans Day: settle on 2026-11-12.")).toBeDefined();
    expect(screen.getByLabelText("Face").getAttribute("aria-invalid")).toBe("true");
  });
});

describe("booking a trade in fixture mode", () => {
  beforeEach(() => {
    expect(booking.problems).toStrictEqual([]);
    // Fixture mode answers the booking, and the bond is found as before.
    deskAnswer.use(...fixtureHandlers({ fixtures: booking.fixtures, generated: [], records: [] }));
    deskAnswer.use(getSecuritiesMockHandler([bond]));
  });

  test("books a ticket within the book's limit", async () => {
    renderApp(routeTree, "/book");
    await fillTicket("25mm", "2026-11-12");
    await waitFor(() => {
      expect(sessionStorage.getItem("showcase.book-trade.draft")).toContain(bond.cusip);
    });
    await confirmByCusip();
    expect(await screen.findByText("Booked trade 48213")).toBeDefined();
    await waitFor(() => {
      expect(sessionStorage.getItem("showcase.book-trade.draft")).toBeNull();
    });
  });

  test("shows the desk's 422 for the ticket over the book's limit", async () => {
    renderApp(routeTree, "/book");
    await fillTicket();
    await waitFor(() => {
      expect(sessionStorage.getItem("showcase.book-trade.draft")).toContain(bond.cusip);
    });
    await confirmByCusip();
    expect(
      await screen.findByText(
        "250,000,000 face is over the book's limit of 100,000,000 for one trade.",
      ),
    ).toBeDefined();
    expect(sessionStorage.getItem("showcase.book-trade.draft")).toContain(bond.cusip);
  });

  test("restores an unfinished ticket as edits that survive a rejected submit", async () => {
    const values = {
      book: "Credit",
      counterparty: "Northwind Securities",
      cusip: bond.cusip,
      face: 250_000_000,
      price: 99.1875,
      settle_date: "2026-11-11",
      side: "Buy",
      trade_date: "2026-10-30",
    };
    sessionStorage.setItem(
      "showcase.book-trade.draft",
      JSON.stringify({ savedAt: Date.now(), values }),
    );
    renderApp(routeTree, "/book");
    await userEvent.setup().click(await screen.findByRole("button", { name: "Restore" }));
    await confirmByCusip();
    expect(await screen.findByText(/250,000,000 face is over/u)).toBeDefined();
    expect(sessionStorage.getItem("showcase.book-trade.draft")).toContain(bond.cusip);
  });
});
