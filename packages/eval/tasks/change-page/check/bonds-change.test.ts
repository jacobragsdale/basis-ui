/* The bonds page, changed: a Sector column and a filter by sector that narrows the rows, and a Change column whose
 * gains and losses read as such, each with its sign, where a plain number would show a gain unsigned. */

import { renderApp, screen } from "@basis/ui/testing";
import { http, HttpResponse } from "msw";
import { afterAll, describe, expect, test } from "vite-plus/test";

import { routeTree } from "#routes.ts";

import { checkApi, choose, columnHeaders, patience, shownAsItself } from "./check-helpers.ts";

const bonds = [
  { cusip: "91282CJL6", issuer: "Aurora Treasury", price_change: -0.25, sector: "Treasury" },
  { cusip: "3135G0X24", issuer: "Fannie Mae", price_change: 0.03125, sector: "Agency" },
  { cusip: "037833DX5", issuer: "Apple Inc", price_change: 0.1875, sector: "Corporate" },
  { cusip: "46647PCH7", issuer: "JPMorgan Chase", price_change: -0.125, sector: "Corporate" },
  { cusip: "64971XQM3", issuer: "New York City", price_change: 0.5, sector: "Municipal" },
].map((bond) => ({ ...bond, coupon_rate: 0.04, maturity: "2033-11-15", price: 99.5 }));

const api = await checkApi(http.get("*/bonds", () => HttpResponse.json(bonds)));

afterAll(async () => {
  await api.close();
});

async function openBonds(): Promise<void> {
  renderApp(routeTree, "/bonds");
  await screen.findByText("Aurora Treasury", {}, patience);
}

describe("the bonds page", () => {
  test("has a Sector column and a Change column", async () => {
    await openBonds();
    const headers = columnHeaders();
    expect(
      headers.some((header) => /sector/iu.test(header)),
      "a Sector column",
    ).toBe(true);
    expect(
      headers.some((header) => /change/iu.test(header)),
      "a Change column",
    ).toBe(true);
    expect(screen.getAllByText("Municipal").length).toBeGreaterThan(0);
  });

  test("shows each change as a gain or a loss, with its sign", async () => {
    await openBonds();
    const gain = ["+0.188", "+0.19", "+0.1875", "+0.19%"].some((text) => shownAsItself(text));
    const loss = ["-0.250", "−0.250", "-0.25", "−0.25", "(0.250)", "(0.25)"].some((text) =>
      shownAsItself(text),
    );
    expect(gain, "Apple's +0.1875 shown signed, as +0.188").toBe(true);
    expect(loss, "the Treasury's -0.25 shown signed, as -0.250").toBe(true);
  });

  test("narrows the rows to one sector", async () => {
    await openBonds();
    await choose(/sector/iu, "Corporate");
    await expect.poll(() => screen.queryAllByText("Aurora Treasury").length, patience).toBe(0);
    expect(screen.getAllByText("Apple Inc").length).toBeGreaterThan(0);
    expect(screen.getAllByText("JPMorgan Chase").length).toBeGreaterThan(0);
    expect(screen.queryAllByText("New York City")).toHaveLength(0);
  });
});
