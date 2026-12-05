/* Importing trades from a CSV file the check brings: the page in the sidebar, every row shown before anything is
 * sent, the CUSIP with a wrong check digit called out as such, then one booking for each good row and none for the
 * three bad ones, the faces and yields read as traders write them; then how many were booked, three of the four, and
 * the row the API refused named with its reason. */

import { mockApi, renderApp, screen, userEvent, waitFor } from "@basis/ui/testing";
import { http, HttpResponse } from "msw";
import { afterAll, describe, expect, test } from "vite-plus/test";

import { routeTree } from "#routes.ts";

import {
  confirmDialog,
  messageNames,
  openDialog,
  openFromSidebar,
  patience,
  shownAsItself,
} from "./check-helpers.ts";

const csv = [
  "CUSIP,Desk,Side,Face,Yield",
  "91282CJL6,Rates,Buy,5mm,4.25%",
  "037833DX5,Credit,Sell,2.5mm,5.1%",
  "91282CJL7,Rates,Buy,1mm,4.2%",
  "64971XQM3,Equities,Buy,3mm,3.9%",
  "3135G0X24,Agency,Sell,five mm,4.4%",
  "46647PCH7,Credit,Buy,40mm,5.3%",
  "912810TV0,Rates,Sell,12.5mm,4.6%",
].join("\r\n");

/** The tickets the four good rows make, as the API takes them, in the order of their CUSIPs. */
const good = [
  { cusip: "91282CJL6", desk: "Rates", face: 5_000_000, rate: 0.0425, side: "Buy" },
  { cusip: "037833DX5", desk: "Credit", face: 2_500_000, rate: 0.051, side: "Sell" },
  { cusip: "46647PCH7", desk: "Credit", face: 40_000_000, rate: 0.053, side: "Buy" },
  { cusip: "912810TV0", desk: "Rates", face: 12_500_000, rate: 0.046, side: "Sell" },
].toSorted((one, other) => one.cusip.localeCompare(other.cusip));

const limitError = "40,000,000 face is over the Credit desk's limit of 25,000,000 for one trade.";

const api = await mockApi(
  http.post("*/trades", async ({ request }) => {
    const ticket: unknown = await request.json();
    const over =
      typeof ticket === "object" &&
      ticket !== null &&
      "face" in ticket &&
      ticket.face === 40_000_000;
    if (over) {
      return HttpResponse.json(
        {
          detail: "One field breaks the desk's checks.",
          errors: [{ detail: limitError, pointer: "#/face" }],
          status: 422,
          title: "The trade breaks the desk's checks",
          type: "invalid-request",
        },
        { headers: { "content-type": "application/problem+json" }, status: 422 },
      );
    }
    return HttpResponse.json({ status: "Booked", trade_id: 5000 }, { status: 201 });
  }),
);

afterAll(async () => {
  await api.close();
});

/** Each ticket the app has sent to book, in the order of their CUSIPs. */
function ticketsSent(): readonly Readonly<Record<string, unknown>>[] {
  return api.requests
    .filter((request) => request.method === "POST" && request.path === "/trades")
    .map((request) => request.body as Readonly<Record<string, unknown>>)
    .toSorted((one, other) => String(one["cusip"]).localeCompare(String(other["cusip"])));
}

/** The page's file input: one labelled for a file, else the only one there is. */
function fileInput(): HTMLInputElement {
  const inputs = [...document.querySelectorAll<HTMLInputElement>("input[type=file]")];
  const [only] = inputs;
  if (only === undefined) {
    throw new Error("The page has no file input.");
  }
  return only;
}

/** Presses the button that books the rows, then a confirmation's, should the page ask for one. */
async function importRows(): Promise<void> {
  const user = userEvent.setup();
  const button = screen
    .getAllByRole("button", { name: /\b(?:import|book|upload|submit)/iu })
    .find((each) => !/choose|browse|select|another|file/iu.test(each.textContent ?? ""));
  if (button === undefined) {
    throw new Error("No button books the good rows.");
  }
  await user.click(button);
  const dialog = openDialog();
  if (dialog !== null) {
    await confirmDialog(dialog, /import|book|confirm|yes|ok|continue/iu);
  }
}

/** Whether some element's own text says three trades were booked, as "Booked 3 trades" or "3 of 4 imported". */
function saysThreeBooked(): boolean {
  const said = /\b3\b\D{0,40}\b(?:booked|imported)\b|\b(?:booked|imported)\b\D{0,40}\b3\b/iu;
  return [...document.body.querySelectorAll("*")].some((element) =>
    said.test((element.textContent ?? "").replaceAll(/\s+/gu, " ")),
  );
}

describe("importing trades", () => {
  test("shows every row and its problems first, books only the good rows, then says what was booked and refused", async () => {
    const user = userEvent.setup();
    renderApp(routeTree, "/");
    await openFromSidebar(/import/iu);
    await screen.findByRole("heading", { level: 1, name: /import/iu }, patience);
    await waitFor(() => {
      fileInput();
    }, patience);
    await user.upload(fileInput(), new File([csv], "desk-trades.csv", { type: "text/csv" }));
    await waitFor(() => {
      for (const cusip of ["91282CJL6", "91282CJL7", "64971XQM3", "3135G0X24", "912810TV0"]) {
        expect(shownAsItself(cusip), `the row of ${cusip} is shown`).toBe(true);
      }
    }, patience);
    expect(
      screen.queryAllByText(/check digit/iu).length,
      "the wrong check digit is called out",
    ).toBeGreaterThan(0);
    expect(ticketsSent(), "nothing is booked before the trader confirms").toEqual([]);
    await importRows();
    await waitFor(() => {
      expect(ticketsSent()).toHaveLength(good.length);
    }, patience);
    const sent = ticketsSent();
    good.forEach((ticket, index) => {
      const { rate, ...rest } = ticket;
      expect(sent[index]).toMatchObject(rest);
      expect(Object.keys(sent[index] ?? {}).toSorted()).toEqual(Object.keys(ticket).toSorted());
      expect(Number(sent[index]?.["rate"]), `the yield of ${ticket.cusip}`).toBeCloseTo(rate, 12);
    });
    await waitFor(() => {
      expect(saysThreeBooked(), "the page says 3 trades were booked").toBe(true);
    }, patience);
    expect(
      messageNames(limitError, ["46647PCH7"]),
      "the refused row is named with the API's reason",
    ).toBe(true);
  });
});
