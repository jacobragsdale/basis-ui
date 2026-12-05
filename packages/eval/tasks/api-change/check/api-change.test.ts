/* The app on the API's v1.1.0: its pinned document is the new one, its fixtures hold bonds as v1.1.0 sends them, a
 * coupon under `coupon` and a currency, and the bonds page reads the renamed field and shows the new one. */

import { renderApp, screen } from "@basis/ui/testing";
import { http, HttpResponse } from "msw";
import { afterAll, describe, expect, test } from "vite-plus/test";

import document from "../../openapi.json";
import { routeTree } from "#routes.ts";

import { checkApi, columnHeaders, expectShown, patience } from "./check-helpers.ts";

const bonds = [
  {
    coupon: 0.04125,
    cusip: "91282CJL6",
    currency: "USD",
    issuer: "Aurora Treasury",
    sector: "Treasury",
  },
  {
    coupon: 0.0275,
    cusip: "XS2345678",
    currency: "EUR",
    issuer: "Bundesrepublik",
    sector: "Treasury",
  },
].map((bond) => ({ ...bond, maturity: "2033-11-15", price: 99.5, price_change: 0.125 }));

const api = await checkApi(http.get("*/bonds", () => HttpResponse.json(bonds)));

afterAll(async () => {
  await api.close();
});

/** Every fixture in fixtures/, as fixture mode reads them. */
const fixtures: Readonly<Record<string, unknown>> = import.meta.glob("../../fixtures/**/*.json", {
  eager: true,
  import: "default",
});

interface Record_ {
  readonly operation_id?: string;
  readonly response?: { readonly status?: number; readonly body?: unknown };
}

/** The bonds the fixtures of `operation` answer with, each as an object. */
function bondsAnswered(operation: string): readonly Readonly<Record<string, unknown>>[] {
  return Object.values(fixtures).flatMap((fixture) => {
    const record = fixture as Record_;
    if (record.operation_id !== operation || (record.response?.status ?? 0) >= 300) {
      return [];
    }
    const body = record.response?.body;
    return (Array.isArray(body) ? body : [body]).filter(
      (bond): bond is Readonly<Record<string, unknown>> =>
        typeof bond === "object" && bond !== null,
    );
  });
}

describe("the app on the API's v1.1.0", () => {
  test("pins the v1.1.0 document", () => {
    expect(document.info.version).toBe("1.1.0");
  });

  test("answers its bonds in its fixtures as v1.1.0 sends them", () => {
    const answered = [...bondsAnswered("list_bonds"), ...bondsAnswered("bond")];
    expect(answered.length, "fixtures of list_bonds or bond").toBeGreaterThan(0);
    for (const bond of answered) {
      expect(bond, String(bond["cusip"])).toHaveProperty("coupon");
      expect(bond, String(bond["cusip"])).toHaveProperty("currency");
      expect(bond, String(bond["cusip"])).not.toHaveProperty("coupon_rate");
    }
  });

  test("shows each bond's coupon and currency on the bonds page", async () => {
    renderApp(routeTree, "/bonds");
    await screen.findByText("Bundesrepublik", {}, patience);
    await expectShown("4.125%");
    expect(
      columnHeaders().some((header) => /currency/iu.test(header)),
      "a Currency column",
    ).toBe(true);
    expect(screen.getAllByText("EUR").length).toBeGreaterThan(0);
  });
});
