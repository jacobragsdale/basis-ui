/* The pages `checkRoutes` opens: each route of the router once, and a route with a parameter at the sample its params
 * give it, or a fixture's, or failing with a line that says how to give one, unless its skip names it with a reason. */

import { describe, expect, test } from "vite-plus/test";

import { loadFixtureFiles } from "#fixtures/load.ts";
import { routeSamples, unsampledLine } from "#testing/route-samples.ts";

/** A fixture of `GET path` answering `status`. */
function fixture(path: string, status: number): Record<string, unknown> {
  return {
    format: "basis-ui-fixture/1",
    operation_id: "bond",
    recorded_at: "2026-11-07T12:00:00Z",
    request: { method: "GET", path },
    response: { status },
  };
}

const { fixtures } = loadFixtureFiles("fixture", {
  "fixtures/bond-US0000000000.json": fixture("/bonds/US0000000000", 404),
  "fixtures/bond-US91282CRF04-coupons.json": fixture("/bonds/US91282CRF04/coupons", 200),
});

describe("the pages checkRoutes opens", () => {
  const paths = ["/", "/bonds/$security", "/books/$book/trades/$", "/trades/"];

  test("opens a route with a parameter at the first fixture of a GET answered with a 2xx whose path it begins", () => {
    expect(routeSamples(paths, { fixtures })).toStrictEqual([
      { path: "/", route: "/" },
      {
        from: "fixtures/bond-US91282CRF04-coupons.json",
        path: "/bonds/US91282CRF04",
        route: "/bonds/$security",
      },
      { problem: unsampledLine("/books/$book/trades/$"), route: "/books/$book/trades/$" },
      { path: "/trades", route: "/trades" },
    ]);
  });

  test("else opens it at a fixture whose operation takes a path parameter of each name the route's does", () => {
    const parameters = { "fixtures/bond-US91282CRF04-coupons.json": { security: "US91282CRF04" } };
    expect(routeSamples(["/bond-terms/$security"], { fixtures, parameters })).toStrictEqual([
      {
        from: "fixtures/bond-US91282CRF04-coupons.json",
        path: "/bond-terms/US91282CRF04",
        route: "/bond-terms/$security",
      },
    ]);
  });

  test("failing a GET, opens it at a fixture of another method answered with a 2xx, as a form's own", () => {
    const sent = (path: string, status: number): Record<string, unknown> => ({
      ...fixture(path, status),
      operation_id: "book_trade",
      request: { method: "POST", path },
    });
    const forms = loadFixtureFiles("fixture", {
      "fixtures/book-trade-7.json": sent("/desks/7/trades", 201),
      "fixtures/book-trade-9-refused.json": sent("/desks/9/trades", 422),
      "fixtures/desk-3.json": fixture("/desks/3", 200),
    }).fixtures;
    const parameters = {
      "fixtures/book-trade-7.json": { deskId: "7" },
      "fixtures/book-trade-9-refused.json": { deskId: "9" },
      "fixtures/desk-3.json": { deskId: "3" },
    };
    const route = ["/book-trade/$deskId"];
    // The GET's, though its file comes last.
    expect(routeSamples(route, { fixtures: forms, parameters })).toStrictEqual([
      { from: "fixtures/desk-3.json", path: "/book-trade/3", route: "/book-trade/$deskId" },
    ]);
    // With no GET, the POST answered with a 201, past the one refused with a 422.
    const sends = forms.filter(({ file }) => file !== "fixtures/desk-3.json").toReversed();
    expect(sends.map(({ file }) => file)).toStrictEqual([
      "fixtures/book-trade-9-refused.json",
      "fixtures/book-trade-7.json",
    ]);
    expect(routeSamples(route, { fixtures: sends, parameters })).toStrictEqual([
      { from: "fixtures/book-trade-7.json", path: "/book-trade/7", route: "/book-trade/$deskId" },
    ]);
  });

  test("takes a sample from params, and says which parameter a sample lacks", () => {
    const params = {
      "/bonds/$security": { security: "US 1" },
      "/books/$book/trades/$": { book: "rates" },
    };
    expect(routeSamples(paths, { fixtures }, { params }).slice(1, 3)).toStrictEqual([
      { from: "checkRoutes' params", path: "/bonds/US%201", route: "/bonds/$security" },
      {
        problem:
          'ERROR /books/$book/trades/$: checkRoutes\' params give it no sample it can be opened at: give a value for each of its parameters, "book", "_splat".',
        route: "/books/$book/trades/$",
      },
    ]);
  });

  test("a route with no sample fails, its line saying how to give it one", () => {
    expect(unsampledLine("/books/$book/trades/$")).toBe(
      'ERROR /books/$book/trades/$: takes a parameter no fixture in fixtures/ gives, so its page was never opened: add a fixture of a request its page makes, or name a sample in checkRoutes\' params, as checkRoutes(routeTree, { params: { "/books/$book/trades/$": { book: "VALUE", _splat: "VALUE" } } }).',
    );
  });

  test("skips a route its skip names with a reason, and fails a skip it cannot keep", () => {
    const skip = {
      "/": "the start page needs nothing",
      "/bonds/$security": "a fixture gives it a sample",
      "/books/$book/trades/$": "a book's trades are made as the test runs",
      "/runs/$run": "no such route",
    };
    expect(routeSamples(paths, { fixtures }, { skip })).toStrictEqual([
      { path: "/trades", route: "/trades" },
      {
        problem:
          "ERROR checkRoutes' skip names /, which can be opened at its own path, since it takes no parameter: remove it from skip, so its page is checked.",
        route: "/",
      },
      {
        problem:
          "ERROR checkRoutes' skip names /bonds/$security, which can be opened at /bonds/US91282CRF04, from fixtures/bond-US91282CRF04-coupons.json: remove it from skip, so its page is checked.",
        route: "/bonds/$security",
      },
      { reason: "a book's trades are made as the test runs", route: "/books/$book/trades/$" },
      {
        problem:
          "ERROR checkRoutes' skip names /runs/$run, which is no route of the router: remove it, or name the route as the router writes its path, such as /bonds/$security.",
        route: "/runs/$run",
      },
    ]);
    expect(
      routeSamples(paths, { fixtures }, { skip: { "/books/$book/trades/$": " " } }),
    ).toContainEqual({
      problem:
        "ERROR checkRoutes' skip gives /books/$book/trades/$ no reason: say why its page cannot be opened in a test, or remove it and give the route a sample.",
      route: "/books/$book/trades/$",
    });
  });
});
