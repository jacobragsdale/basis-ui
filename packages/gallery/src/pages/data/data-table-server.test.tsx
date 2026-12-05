import "#styles.css";

import { createQueryClient } from "@basis/ui";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { afterEach, beforeEach, describe, expect, test } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { firstId, holdAnswers, requests, tradeCount } from "./data-table-server-api.ts";
import { serverTradesRouter } from "./data-table-server-router.ts";
import { TradesPage } from "./data-table-server.tsx";

type Router = ReturnType<typeof serverTradesRouter>;

/** The trades a page of the section holds. */
const pageSize = 10;

const table = page.getByRole("table", { name: "Trades" });
const status = page.getByRole("status");
const previous = page.getByRole("button", { name: "Previous page" });
const next = page.getByRole("button", { name: "Next page" });

/** The pages asked of the API, in order, the first where a request names none. */
function pagesAsked(): number[] {
  return requests.map((request) => request.page ?? 1);
}

/** The first column's text in each row: the trades' ids. */
function tradeIds(): string[] {
  return [...table.element().querySelectorAll("tbody tr")].map(
    (row) => row.querySelector("td")?.textContent ?? "",
  );
}

/** The trades page at `address`, in a router and a query client of its own, once its first rows are up. */
async function openTrades(address = "/"): Promise<Router> {
  const router = serverTradesRouter(TradesPage, address);
  // The query client BasisApp gives an app, whose answers stay fresh for 30 s.
  const client = createQueryClient();
  await render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  await expect.element(status).toBeVisible();
  return router;
}

/** The search parameters the router's address holds, as plain data. */
function searchOf(router: Router): unknown {
  return structuredClone(router.state.location.search);
}

beforeEach(async () => {
  requests.length = 0;
  await page.viewport(1280, 800);
});

// A test that pressed Next leaves the pointer where the next test draws it, and a button drawn under a pointer at
// rest is entered, which fetches a page no test asked for: so each test takes the pointer off the page as it ends.
afterEach(async () => {
  await userEvent.unhover(document.body);
});

describe("DataTable of the API's pages", () => {
  test("opens at the first page, asks for it alone, and counts its rows by the API's total", async () => {
    await openTrades();
    await expect.element(status).toHaveTextContent("Rows 1–10 of 1,240");
    await expect.element(page.getByText("Page 1 of 124")).toBeVisible();
    expect(tradeIds()).toHaveLength(pageSize);
    expect(tradeIds()[0]).toBe(String(firstId + tradeCount));
    await expect.element(previous).toHaveAttribute("aria-disabled", "true");
    await expect.element(next).not.toHaveAttribute("aria-disabled", "true");
    expect(pagesAsked()).toStrictEqual([1]);
    expect(requests[0]?.page_size).toBe(pageSize);
  });

  test("Next asks for the next page and keeps it in the address, and Back goes to the page before", async () => {
    const router = await openTrades();
    await next.click();
    await expect.element(status).toHaveTextContent("Rows 11–20 of 1,240");
    expect(searchOf(router)).toStrictEqual({ page: 2 });
    expect(pagesAsked()).toContain(2);
    expect(tradeIds()[0]).toBe(String(firstId + tradeCount - pageSize));
    await expect.element(previous).not.toHaveAttribute("aria-disabled", "true");
    router.history.back();
    await expect.element(status).toHaveTextContent("Rows 1–10 of 1,240");
    expect(searchOf(router)).toStrictEqual({});
  });

  test("a link to a page opens at it", async () => {
    await openTrades("/?page=124");
    await expect.element(status).toHaveTextContent("Rows 1,231–1,240 of 1,240");
    await expect.element(next).toHaveAttribute("aria-disabled", "true");
    expect(pagesAsked()).toStrictEqual([124]);
  });

  test("a link to a page that cannot be opens the first", async () => {
    await openTrades("/?page=x");
    await expect.element(status).toHaveTextContent("Rows 1–10 of 1,240");
    expect(pagesAsked()).toStrictEqual([1]);
  });

  test("a page past the last shows no rows, and Previous goes to the last page", async () => {
    const router = await openTrades("/?page=300");
    await expect.element(status).toHaveTextContent("No rows on page 300, of 1,240");
    await previous.click();
    await expect.element(status).toHaveTextContent("Rows 1,231–1,240 of 1,240");
    expect(searchOf(router)).toStrictEqual({ page: 124 });
  });

  test("the rows stay on screen, the table busy, while the next page loads", async () => {
    await openTrades();
    const first = tradeIds();
    const release = holdAnswers();
    try {
      await next.click();
      await expect.element(status).toHaveTextContent("Loading rows 11–20 of 1,240");
      expect(tradeIds()).toStrictEqual(first);
      await expect.element(table).toHaveAttribute("aria-busy", "true");
    } finally {
      release();
    }
  });

  test("the next page's rows take the place of the page before's once they come", async () => {
    await openTrades();
    const release = holdAnswers();
    await next.click();
    await expect.element(table).toHaveAttribute("aria-busy", "true");
    release();
    await expect.element(status).toHaveTextContent("Rows 11–20 of 1,240");
    await expect.element(table).not.toHaveAttribute("aria-busy");
    expect(tradeIds()[0]).toBe(String(firstId + tradeCount - pageSize));
  });

  test("the next page is fetched as the pointer rests on Next, before it is pressed, and not before", async () => {
    await openTrades();
    expect(pagesAsked()).toStrictEqual([1]);
    await userEvent.hover(next);
    await expect.poll(pagesAsked).toStrictEqual([1, 2]);
    await next.click();
    await expect.element(status).toHaveTextContent("Rows 11–20 of 1,240");
    expect(pagesAsked().filter((asked) => asked === 2)).toHaveLength(1);
  });

  test("a filter's change goes back to the first page and asks the API for it filtered", async () => {
    const router = await openTrades("/?page=3");
    await expect.element(status).toHaveTextContent("Rows 21–30 of 1,240");
    await page.getByRole("combobox", { name: "Desk" }).click();
    await page.getByRole("option", { name: "Credit" }).click();
    await expect.element(status).toHaveTextContent("Rows 1–10 of 413");
    expect(searchOf(router)).toStrictEqual({ desk: "Credit" });
    expect(requests.at(-1)).toMatchObject({ desk: "Credit", page: 1 });
  });

  test("the table sorts, filters and exports nothing of its one page", async () => {
    await openTrades();
    await expect.element(status).toHaveTextContent("Rows 1–10 of 1,240");
    await expect
      .element(table.getByRole("columnheader", { name: "Issuer" }).getByRole("button"))
      .not.toBeInTheDocument();
    await expect
      .element(page.getByRole("searchbox", { name: "Filter Trades" }))
      .not.toBeInTheDocument();
    await expect.element(page.getByRole("button", { name: "Export CSV" })).not.toBeInTheDocument();
  });
});
