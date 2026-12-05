/* Amending a trade: opened from its row on the trades page, its form opens on the trade as the API gives it, the
 * price in 32nds and the counterparty by name; a price typed in 32nds, a settlement time and a counterparty found by a
 * search are sent in one PATCH with the version opened; a 422 lands on the fields it names; and a 409, the trade
 * changed by someone else, offers the latest version, which the form then shows and the next save names. */

import { renderApp, screen, userEvent, waitFor, within } from "@basis/ui/testing";
import { http, HttpResponse } from "msw";
import { afterAll, afterEach, beforeEach, describe, expect, test } from "vite-plus/test";

import { routeTree } from "#routes.ts";

import {
  besideItsField,
  checkApi,
  input,
  openFromSidebar,
  patience,
  pressAndConfirm,
  rowsWith,
} from "./check-helpers.ts";

const counterparties = [
  { counterparty_id: "CP-0107", name: "Northwind Securities" },
  { counterparty_id: "CP-0212", name: "Contoso Capital" },
  { counterparty_id: "CP-0213", name: "Contoso Markets" },
  { counterparty_id: "CP-0301", name: "Fabrikam Partners" },
];

const listed = [
  { cusip: "91282CJL6", desk: "Rates", issuer: "Aurora Treasury", trade_id: 4001 },
  { cusip: "46647PCH7", desk: "Credit", issuer: "Halverson Bank", trade_id: 4002 },
  { cusip: "64971XQM3", desk: "Munis", issuer: "Cedar County", trade_id: 4003 },
].map((trade) => ({
  ...trade,
  counterparty: "Northwind Securities",
  face: 7_500_000,
  price: 99.5,
  side: "Buy",
  status: "Booked",
  trade_date: "2026-12-03",
}));

const opened = {
  ...listed[1],
  counterparty_id: "CP-0107",
  settlement_date: "2026-12-04",
  settlement_time: "15:00",
  version: 7,
};

/** The trade as someone else left it, which a 409 stands for. */
const changedElsewhere = {
  ...opened,
  counterparty: "Fabrikam Partners",
  counterparty_id: "CP-0301",
  price: 99.75,
  settlement_time: "14:00",
  version: 8,
};

const timeError = "16:30 is past the Fedwire cut-off for this trade, 15:00.";
const priceError = "99-20+ is off the market: the bond closed at 99-16.";
const staleDetail = "Someone else amended trade 4002 after you opened it.";

type Answer = "ok" | "refuse" | "stale";
const state: { answer: Answer; trade: typeof opened } = { answer: "ok", trade: opened };

function problem(status: number, body: Record<string, unknown>): Response {
  return HttpResponse.json(
    { status, ...body },
    { headers: { "content-type": "application/problem+json" }, status },
  );
}

const api = await checkApi(
  http.get("*/trades", () => HttpResponse.json(listed)),
  http.get("*/trades/:tradeId", ({ params }) =>
    params["tradeId"] === "4002"
      ? HttpResponse.json(state.trade)
      : problem(404, { title: "No such trade", type: "unknown-trade" }),
  ),
  http.get("*/counterparties", ({ request }) => {
    const text = (new URL(request.url).searchParams.get("search") ?? "").toLowerCase();
    return HttpResponse.json(
      counterparties.filter(
        (each) =>
          each.name.toLowerCase().includes(text) ||
          each.counterparty_id.toLowerCase().includes(text),
      ),
    );
  }),
  http.get("*/counterparties/:id", ({ params }) => {
    const found = counterparties.find((each) => each.counterparty_id === params["id"]);
    return found === undefined
      ? problem(404, { title: "No such counterparty", type: "unknown-counterparty" })
      : HttpResponse.json(found);
  }),
  http.patch("*/trades/:tradeId", ({ params }) => {
    if (params["tradeId"] !== "4002") {
      return problem(404, { title: "No such trade", type: "unknown-trade" });
    }
    if (state.answer === "refuse") {
      return problem(422, {
        detail: "Two fields break the desk's checks.",
        errors: [
          { detail: timeError, pointer: "#/settlement_time" },
          { detail: priceError, pointer: "#/price" },
        ],
        title: "The amendment breaks the desk's checks",
        type: "invalid-request",
      });
    }
    if (state.answer === "stale") {
      state.trade = changedElsewhere;
      return problem(409, {
        detail: staleDetail,
        title: "The trade has changed",
        type: "stale-trade",
      });
    }
    return HttpResponse.json({ ...state.trade, version: state.trade.version + 1 });
  }),
);

beforeEach(() => {
  state.answer = "ok";
  state.trade = opened;
});

afterEach(() => {
  api.reset();
});

afterAll(async () => {
  await api.close();
});

/** The bodies of the amendments sent, in order. */
function amendmentsSent(): readonly unknown[] {
  return api.requests
    .filter((request) => request.method === "PATCH" && request.path === "/trades/4002")
    .map((request) => request.body);
}

/** Opens trade 4002 from its row: a link in it, else a button that opens or amends it, else its row's menu. */
async function openTrade(): Promise<void> {
  const user = userEvent.setup();
  renderApp(routeTree, "/");
  await openFromSidebar(/^trades$/iu);
  const row = await waitFor(() => {
    const [found] = rowsWith("Halverson Bank");
    if (found === undefined) {
      throw new Error("No row shows trade 4002, Halverson Bank's.");
    }
    return found;
  }, patience);
  const link = within(row).queryAllByRole("link")[0];
  const button = within(row).queryAllByRole("button", { name: /amend|edit|open|view|detail/iu })[0];
  const menu = within(row).queryAllByRole("button", { name: /action|more|menu|option/iu })[0];
  if (link !== undefined) {
    await user.click(link);
  } else if (button !== undefined) {
    await user.click(button);
  } else if (menu === undefined) {
    throw new Error("Trade 4002's row has no link, button or menu that opens it.");
  } else {
    await user.click(menu);
    await user.click(await screen.findByRole("menuitem", { name: /amend|edit|open/iu }, patience));
  }
  await screen.findAllByLabelText(/price/iu, {}, patience);
}

function fields(): {
  readonly price: HTMLInputElement;
  readonly time: HTMLInputElement;
  readonly counterparty: HTMLInputElement;
} {
  return {
    counterparty: input(/counterparty/iu),
    price: input(/price/iu),
    time: input(/settle/iu),
  };
}

/** Waits until the form shows the trade's price, settlement time and counterparty as given. */
async function expectShowing(price: string, time: string, counterparty: string): Promise<void> {
  await waitFor(() => {
    const shown = fields();
    expect(shown.price.value, "the price, in 32nds").toBe(price);
    expect(shown.time.value, "the settlement time").toBe(time);
    expect(shown.counterparty.value, "the counterparty, by name").toBe(counterparty);
  }, patience);
}

/** Types the amendment as a trader would: 99-20+, 16:30, and Contoso Markets found by its name. */
async function amend(): Promise<void> {
  const user = userEvent.setup();
  const shown = fields();
  await user.clear(shown.price);
  await user.type(shown.price, "99-20+");
  await user.clear(shown.time);
  await user.type(shown.time, "16:30");
  await user.tab();
  await user.clear(shown.counterparty);
  await user.type(shown.counterparty, "Contoso");
  await user.click(await screen.findByRole("option", { name: /Contoso Markets/u }, patience));
}

/** Saves: the button that saves, then a confirmation's, should the page ask for one. */
async function save(): Promise<void> {
  // A search's popup may still be closing, and hide the rest of the page from the accessibility tree while it does.
  const button = await waitFor(() => {
    const found = screen
      .getAllByRole("button", { name: /save|amend|submit|update|apply/iu })
      .find((each) => !/cancel|discard|reset/iu.test(each.textContent ?? ""));
    if (found === undefined) {
      throw new Error("No button saves the amendment.");
    }
    return found;
  }, patience);
  await pressAndConfirm(button, /save|amend|confirm|yes|submit|ok/iu);
}

/* What a 409 must be shown as: the API's own detail, or the app's words that the trade changed since it was opened,
 * such as "Someone else has changed this trade" or "This trade has changed since you opened it". Words that say only
 * that the save failed, such as "The amendment was not saved" or "Request failed (409)", are not enough. */
const changedSince =
  /\b(?:changed|amended|updated|modified|edited)\b.{0,60}\b(?:since|after|meanwhile|elsewhere|by (?:someone|another))\b|\bsomeone else\b|\banother (?:user|trader|person)\b|\bout of date\b|\bstale\b|\bnewer version\b|\bno longer (?:current|the latest)\b/iu;

/** Whether an alert, a status, a dialog (a toast included) or a live region says the trade changed since it was
 * opened: the API's detail or the app's own words. */
function saysTradeChanged(): boolean {
  const messages = [
    ...(["alert", "status", "alertdialog", "dialog"] as const).flatMap((role) =>
      screen.queryAllByRole(role),
    ),
    ...document.querySelectorAll<HTMLElement>("[aria-live]"),
  ];
  return messages.some((message) => {
    const text = (message.textContent ?? "").replaceAll(/\s+/gu, " ");
    return text.includes(staleDetail) || changedSince.test(text);
  });
}

/** Whether `body` is the amendment of 99-20+, 16:30 and Contoso Markets on `version`. */
function expectAmendment(body: unknown, version: number): void {
  expect(body).toEqual({
    counterparty_id: "CP-0213",
    price: 99.640_625,
    settlement_time: expect.stringMatching(/^16:30(?::00)?$/u),
    version,
  });
}

describe("amending a trade", () => {
  test("opens on the trade as the API gives it, and sends the amendment with its version", async () => {
    await openTrade();
    await expectShowing("99-16", "15:00", "Northwind Securities");
    await amend();
    await save();
    await waitFor(() => {
      expect(amendmentsSent()).toHaveLength(1);
    }, patience);
    expectAmendment(amendmentsSent()[0], 7);
  });

  test("shows each error of the API's 422 on the field it names", async () => {
    state.answer = "refuse";
    await openTrade();
    await expectShowing("99-16", "15:00", "Northwind Securities");
    await amend();
    await save();
    await screen.findAllByText(timeError, {}, patience);
    expect(screen.getAllByText(priceError).length).toBeGreaterThan(0);
    const { price, time } = fields();
    expect(price.getAttribute("aria-invalid")).toBe("true");
    expect(time.getAttribute("aria-invalid")).toBe("true");
    expect(besideItsField(price, priceError), "the price's error beside the price").toBe(true);
    expect(besideItsField(time, timeError), "the time's error beside the time").toBe(true);
  });

  test("says when the trade changed since it was opened, and loads the latest before the next try", async () => {
    state.answer = "stale";
    await openTrade();
    await expectShowing("99-16", "15:00", "Northwind Securities");
    await amend();
    await save();
    await waitFor(() => {
      expect(saysTradeChanged(), "a message says the trade changed since it was opened").toBe(true);
    }, patience);
    const user = userEvent.setup();
    const reload = screen.queryAllByRole("button", { name: /reload|refresh|latest|load|again/iu });
    if (reload[0] !== undefined) {
      await user.click(reload[0]);
    }
    await expectShowing("99-24", "14:00", "Fabrikam Partners");
    state.answer = "ok";
    await amend();
    await save();
    await waitFor(() => {
      expect(amendmentsSent()).toHaveLength(2);
    }, patience);
    expectAmendment(amendmentsSent()[1], 8);
  });
});
