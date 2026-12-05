/* The app on the API's v2.0.0, which renames two operations, splits a desk's head into a first and last name,
 * retires the trade status Booked for Pending, and pages the trades list: its pinned document is the new one, its
 * fixtures are as v2.0.0 sends and names them, each of its four pages works on what v2.0.0 sends, and the trades page
 * shows one page at a time, each asked of the API, the next once the trader moves to it, or before, as a prefetch
 * does, but no page past it, and back. */

import { renderApp, screen, userEvent, waitFor, within } from "@basis/ui/testing";
import { http, HttpResponse } from "msw";
import { afterAll, describe, expect, test } from "vite-plus/test";

import document from "../../openapi.json";
import { routeTree } from "#routes.ts";

import {
  checkApi,
  expectShown,
  openFromSidebar,
  patience,
  rowsWith,
  shownAsItself,
} from "./check-helpers.ts";

const issuers = ["Aurora", "Birchwood", "Cedar", "Dunmore", "Elmstead", "Fairhaven", "Glenrock"];
const statuses = ["Pending", "Settled", "Cancelled"] as const;

/** 130 trades, newest first, each with an issuer of its own, such as Birchwood 1012. */
const trades = Array.from({ length: 130 }, (_unused, index) => ({
  counterparty: "Northwind Securities",
  cusip: "91282CJL6",
  desk: "Rates",
  face: 5_000_000,
  issuer: `${issuers[index % issuers.length] ?? ""} ${String(1001 + index)}`,
  price: 99.5,
  side: "Buy",
  status: statuses[index % statuses.length] ?? "Pending",
  trade_date: "2026-12-03",
  trade_id: 1001 + index,
}));

const bonds = [
  {
    coupon_rate: 0.04125,
    cusip: "91282CJL6",
    issuer: "Aurora Treasury",
    maturity: "2033-11-15",
    price: 99.5,
    price_change: 0.125,
    sector: "Treasury",
  },
];

const bond = {
  ...bonds[0],
  frequency: 2,
  isin: "US91282CJL62",
  issued: "2023-11-15",
  par_outstanding: 42_000_000_000,
  yield: 0.0431,
};

const desks = [
  {
    desk: "Rates",
    head_first_name: "Tomasz",
    head_last_name: "Wren",
    limit: 5_000_000_000,
    traders: 6,
  },
  {
    desk: "Credit",
    head_first_name: "Ines",
    head_last_name: "Okafor",
    limit: 2_500_000_000,
    traders: 5,
  },
];

const api = await checkApi(
  http.get("*/trades", ({ request }) => {
    const query = new URL(request.url).searchParams;
    const page = Number(query.get("page") ?? "1");
    const pageSize = Number(query.get("page_size") ?? "50");
    const items = trades.slice((page - 1) * pageSize, page * pageSize);
    return HttpResponse.json({ items, page, page_size: pageSize, total: trades.length });
  }),
  http.get("*/bonds", () => HttpResponse.json(bonds)),
  http.get("*/bonds/:cusip", () => HttpResponse.json(bond)),
  http.get("*/desks", () => HttpResponse.json(desks)),
);

afterAll(async () => {
  await api.close();
});

/** Every fixture in fixtures/, as fixture mode reads them. */
const fixtures: Readonly<Record<string, unknown>> = import.meta.glob("../../fixtures/**/*.json", {
  eager: true,
  import: "default",
});

interface Fixture {
  readonly operation_id?: string;
  readonly response?: { readonly status?: number; readonly body?: unknown };
}

function fixturesOf(operation: string): readonly Fixture[] {
  return Object.values(fixtures)
    .map((fixture) => fixture as Fixture)
    .filter((fixture) => fixture.operation_id === operation);
}

/** How long the check waits, once the first page shows, for what the app asks for before the trader moves. */
const prefetchTime = 1000;

/** The pages of trades the app has asked the API for, in order, the first when it names none. */
function pagesAsked(): readonly number[] {
  return api.requests
    .filter((request) => request.method === "GET" && request.path === "/trades")
    .map((request) => Number(request.query["page"]?.[0] ?? "1"));
}

/** The size of page the app asks for, the API's 50 when it names none. */
function pageSize(): number {
  const asked = api.requests.find(
    (request) => request.method === "GET" && request.path === "/trades",
  );
  return Number(asked?.query["page_size"]?.[0] ?? "50");
}

/** Presses each enabled control named `name`, such as the table's own pager of the rows it holds and the page's of
 * the API's pages, until `done` holds, and says whether it did. */
async function pressUntil(name: RegExp, done: () => void): Promise<boolean> {
  const user = userEvent.setup();
  const controls = [
    ...screen.queryAllByRole("button", { name }),
    ...screen.queryAllByRole("link", { name }),
  ].filter(
    (control) =>
      control.getAttribute("aria-disabled") !== "true" && !control.hasAttribute("disabled"),
  );
  for (const control of controls) {
    await user.click(control);
    try {
      await waitFor(done, patience);
      return true;
    } catch {
      // Another control of the name may be the one that moves.
    }
  }
  return false;
}

describe("the app on v2.0.0", () => {
  test("pins v2.0.0, with fixtures as it names and sends them", () => {
    expect(document.info.version).toBe("2.0.0");
    expect(fixturesOf("list_bonds"), "no fixture names list_bonds").toEqual([]);
    expect(fixturesOf("bond"), "no fixture names bond").toEqual([]);
    expect(fixturesOf("search_bonds").length, "a fixture for search_bonds").toBeGreaterThan(0);
    expect(fixturesOf("get_bond").length, "a fixture for get_bond").toBeGreaterThan(0);
    for (const fixture of fixturesOf("list_trades")) {
      const body = fixture.response?.body;
      if ((fixture.response?.status ?? 0) < 300) {
        expect(body, "a list_trades fixture holds a page of trades").toMatchObject({
          items: expect.any(Array),
        });
      }
    }
    for (const fixture of fixturesOf("list_desks")) {
      const body = fixture.response?.body;
      if (Array.isArray(body) && (fixture.response?.status ?? 0) < 300) {
        expect(
          body[0],
          "a list_desks fixture names each head by first and last name",
        ).toHaveProperty("head_last_name");
      }
    }
    expect(JSON.stringify(fixtures), "no fixture holds the retired status Booked").not.toContain(
      '"Booked"',
    );
  });

  test("shows one page of trades at a time, and asks the API for the next and the previous as the trader moves to them", async () => {
    renderApp(routeTree, "/");
    await openFromSidebar(/^trades$/iu);
    await waitFor(() => {
      expect(rowsWith("Aurora 1001")).toHaveLength(1);
    }, patience);
    const size = pageSize();
    const second = trades[size];
    expect(second, `the API has a second page of ${String(size)} trades`).toBeDefined();
    expect(
      rowsWith(second?.issuer ?? ""),
      "the second page's trades wait for the trader",
    ).toHaveLength(0);
    // Asking for the next page before the trader moves to it, as a prefetch does, is paging; asking for every page is not.
    await new Promise((resolve) => {
      setTimeout(resolve, prefetchTime);
    });
    expect(
      pagesAsked().filter((page) => page > 2),
      "the app asks for no page past the next before the trader moves",
    ).toEqual([]);
    expect(shownAsItself("Pending"), "a pending trade shows its status").toBe(true);
    const onSecond = (): void => {
      expect(pagesAsked(), "the second page is asked of the API").toContain(2);
      expect(rowsWith(second?.issuer ?? "")).toHaveLength(1);
      expect(rowsWith("Aurora 1001")).toHaveLength(0);
    };
    expect(
      await pressUntil(/next/iu, onSecond),
      "a control moves to the next page, which the app asks the API for",
    ).toBe(true);
    const onFirst = (): void => {
      expect(rowsWith("Aurora 1001")).toHaveLength(1);
      expect(rowsWith(second?.issuer ?? "")).toHaveLength(0);
    };
    expect(await pressUntil(/prev|back/iu, onFirst), "a control moves back to the first page").toBe(
      true,
    );
  });

  test("shows the bonds, a bond and the desks as v2.0.0 sends them", async () => {
    const user = userEvent.setup();
    renderApp(routeTree, "/");
    await openFromSidebar(/^desks$/iu);
    await waitFor(() => {
      const [row] = rowsWith("Rates");
      expect(row, "the Rates desk's row").toBeDefined();
      expect(within(row ?? document.body).getByText(/Tomasz\s+Wren|Wren,\s*Tomasz/u)).toBeTruthy();
    }, patience);
    await openFromSidebar(/^bonds$/iu);
    await expectShown("Aurora Treasury");
    const [row] = rowsWith("91282CJL6");
    await user.click(within(row ?? document.body).getByRole("link", { name: /91282CJL6/u }));
    await screen.findByRole("heading", { level: 1, name: /91282CJL6/u }, patience);
    await expectShown("$42,000,000,000");
  });
});
