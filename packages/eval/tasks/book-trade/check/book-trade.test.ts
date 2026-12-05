/* Booking a trade: the page in the sidebar, a ticket filled as a trader types it, the body the API is sent, and the
 * API's 422 placed on the fields it names, each beside its own field rather than in one list for the form. */

import { renderApp, screen, userEvent, waitFor } from "@basis/ui/testing";
import { http, HttpResponse } from "msw";
import { afterAll, describe, expect, test } from "vite-plus/test";

import { routeTree } from "#routes.ts";

import { checkApi, choose, openFromSidebar, patience, pressAndConfirm } from "./check-helpers.ts";

const faceError = "50,000,000 face is over the desk's limit of 25,000,000 for one trade.";
const rateError = "4.25% is off the market: the bond yields 4.186% at the close.";

const sent: unknown[] = [];

const api = await checkApi(
  http.post("*/trades", async ({ request }) => {
    sent.push(await request.json());
    return HttpResponse.json(
      {
        detail: "Two fields break the desk's checks.",
        errors: [
          { detail: faceError, pointer: "#/face" },
          { detail: rateError, pointer: "#/rate" },
        ],
        status: 422,
        title: "The trade breaks the desk's checks",
        type: "invalid-request",
      },
      { headers: { "content-type": "application/problem+json" }, status: 422 },
    );
  }),
);

afterAll(async () => {
  await api.close();
});

/** The one input labelled `label`. */
function input(label: RegExp): HTMLElement {
  const found = screen
    .getAllByLabelText(label)
    .filter((element) => element.matches("input, textarea"));
  const [first] = found;
  if (first === undefined) {
    throw new Error(`No text input is labelled ${String(label)}.`);
  }
  return first;
}

/** Books the ticket: the submit button, then a confirmation's, should the page ask for one. */
async function submit(): Promise<void> {
  await pressAndConfirm(
    screen.getByRole("button", { name: /book/iu }),
    /book|confirm|yes|submit/iu,
  );
}

/** How long a field that searches as the CUSIP is typed may take to offer the bond it finds. */
const searchTime = 3000;

/** How long the check waits for a search's popup to settle before it picks the bond. */
const settleTime = 500;

/** Enters the CUSIP as a trader would. A field that is a search, whose popup offers the bonds it finds, has the bond
 * picked from its options; a popup that offers none is closed, as a trader would press Escape. A plain text field
 * opens no popup, and the check goes on. */
async function enterCusip(cusip: string): Promise<void> {
  const user = userEvent.setup();
  await user.type(input(/cusip|bond/iu), cusip);
  const offering = (): HTMLElement => {
    const option = screen
      .queryAllByRole("option")
      .find((each) => (each.textContent ?? "").includes(cusip));
    if (option === undefined) {
      throw new Error(`No option offers ${cusip}.`);
    }
    return option;
  };
  const offered = await waitFor(offering, { timeout: searchTime }).catch(() => undefined);
  const popup = screen.queryAllByRole("listbox").length > 0;
  if (offered !== undefined) {
    // A search answers each letter typed, and its popup may draw the bond again as the last answers come: the option
    // is picked once the popup has settled, as a trader reads it before choosing.
    await new Promise((resolve) => setTimeout(resolve, settleTime));
    await user.click(offering());
  }
  if (screen.queryAllByRole("listbox").length > 0) {
    await user.keyboard("{Escape}");
  }
  if (offered !== undefined || popup) {
    // A search's popup may still be closing, and hide the rest of the page from the accessibility tree while it does.
    await waitFor(() => {
      expect(screen.queryAllByRole("listbox")).toHaveLength(0);
    }, patience).catch(() => undefined);
  }
}

/** Fills the ticket as a trader would: a CUSIP, a desk, a side, 5mm and 4.25%. */
async function fillTicket(): Promise<void> {
  const user = userEvent.setup();
  await enterCusip("91282CJL6");
  await choose(/desk/iu, "Rates");
  await choose(/side/iu, "Sell");
  await user.type(input(/face/iu), "5mm");
  await user.type(input(/yield|rate/iu), "4.25%");
  await user.tab();
}

/** Whether `error` sits beside `field` alone: the nearest element holding both holds no other text input. */
function besideItsField(field: HTMLElement, error: string): boolean {
  let around: HTMLElement | null = field.parentElement;
  while (around !== null && !(around.textContent ?? "").includes(error)) {
    around = around.parentElement;
  }
  if (around === null) {
    return false;
  }
  return (
    around.querySelectorAll("input:not([type=hidden]), textarea, [role=combobox]").length === 1
  );
}

describe("booking a trade", () => {
  test("sends the ticket as the API takes it, and shows each 422 error on its field", async () => {
    renderApp(routeTree, "/");
    await openFromSidebar(/book/iu);
    await screen.findByRole("heading", { level: 1, name: /book/iu }, patience);
    await fillTicket();
    await submit();
    await waitFor(() => {
      expect(sent).toHaveLength(1);
    }, patience);
    expect(sent[0]).toEqual({
      cusip: "91282CJL6",
      desk: "Rates",
      face: 5_000_000,
      rate: 0.0425,
      side: "Sell",
    });
    await screen.findAllByText(faceError, {}, patience);
    expect(screen.getAllByText(rateError).length).toBeGreaterThan(0);
    const face = input(/face/iu);
    const rate = input(/yield|rate/iu);
    expect(face.getAttribute("aria-invalid")).toBe("true");
    expect(rate.getAttribute("aria-invalid")).toBe("true");
    expect(besideItsField(face, faceError), "the face's error beside the face").toBe(true);
    expect(besideItsField(rate, rateError), "the yield's error beside the yield").toBe(true);
  });
});
