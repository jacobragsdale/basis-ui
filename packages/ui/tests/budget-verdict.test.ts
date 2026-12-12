/* `vp run budget`'s verdict, without a browser: the line it prints for each route, the `ERROR` line for a route over
 * its budget, naming its largest files and what grew since it last passed, the budget a route without one is held to,
 * the `ERROR` line of a route whose page never showed, and the stand-in user's token the budget signs in with. */

import { describe, expect, test } from "vite-plus/test";

import { verdict } from "#preset/budget-options.ts";
import type { BudgetHistory, RouteWeight } from "#preset/budget-options.ts";
import { notShownLine, shownOf, standInToken } from "#preset/budget-page.ts";
import { entryScripts } from "#preset/budget-record.ts";

/** A route's weight of one script and one stylesheet, and the entry's script beside them. */
function weightOf(
  route: string,
  { js, css, entry = 0 }: { readonly js: number; readonly css: number; readonly entry?: number },
): RouteWeight {
  const files = [
    { bytes: js - entry, file: `assets/${route === "/" ? "home" : route.slice(1)}-Ab3dE6gH.js` },
    { bytes: entry, file: "assets/index-BH3Vat0m.js" },
    { bytes: css, file: "assets/index-CsxXUdTP.css" },
  ].filter(({ bytes }) => bytes > 0);
  return { css, files, js, route };
}

describe(verdict, () => {
  const budget = { "/": { css: 25, js: 180 }, "/positions": { css: 25, js: 200 } };

  test("unlisted routes cannot inherit another page's worker allowance", () => {
    const weight = {
      ...weightOf("/new", { css: 1, js: 1 }),
      files: [{ file: "assets/engine-Ab3dE6gH.wasm", bytes: 1000 }],
      wasm: 1000,
    };
    const result = verdict([weight], { "/": { css: 33, js: 500, wasm: 1600 } });
    expect(result.over).toBe(true);
    expect(result.lines[0]).toContain("without an explicit WebAssembly budget");
    expect(result.lines[0]).toContain("wasm: 10");
  });

  test("one line a route, aligned, when each is within its budget, and each recorded as passed", () => {
    const weights = [
      weightOf("/", { css: 22_400, js: 174_049 }),
      weightOf("/positions", { css: 22_400, js: 199_999 }),
    ];
    expect(verdict(weights, budget)).toStrictEqual({
      lines: [
        "/           JS 174.0 of 180 kB, CSS 22.4 of 25 kB, gzipped",
        "/positions  JS 200.0 of 200 kB, CSS 22.4 of 25 kB, gzipped",
      ],
      over: false,
      passed: weights,
    });
  });

  test("an ERROR line for each kind a route loads too much of, naming its largest files and the fix", () => {
    const weights = [
      weightOf("/", { css: 22_400, js: 174_049 }),
      weightOf("/positions", { css: 25_001, entry: 150_000, js: 200_001 }),
    ];
    expect(
      verdict(weights, budget, { entries: ["assets/index-BH3Vat0m.js"], passed: {} }),
    ).toStrictEqual({
      lines: [
        "/           JS 174.0 of 180 kB, CSS 22.4 of 25 kB, gzipped",
        "ERROR /positions loads 200.0 kB of JavaScript gzipped, over its budget of 200 kB; its largest scripts are assets/index-BH3Vat0m.js 150.0 kB (the entry, which every route loads) and assets/positions-Ab3dE6gH.js 50.0 kB: load what the page does not show at first through a lazy import, or raise the route's budget in vite.config.ts if the page needs it all.",
        "ERROR /positions loads 25.0 kB of CSS gzipped, over its budget of 25 kB; its largest stylesheets are assets/index-CsxXUdTP.css 25.0 kB: load what the page does not show at first through a lazy import, or raise the route's budget in vite.config.ts if the page needs it all.",
      ],
      over: true,
      passed: [weights[0]],
    });
  });

  test("names what grew since the route last passed, and a value import to move when the entry grew", () => {
    const history: BudgetHistory = {
      entries: ["assets/index-QrStUvWx.js"],
      passed: {
        "/": {
          at: "2026-12-01T09:00:00.000Z",
          files: { "assets/home-*.js": 1300, "assets/index-*.js": 243_500 },
        },
      },
    };
    const grown: RouteWeight = {
      css: 22_400,
      files: [
        { bytes: 1300, file: "assets/home-Zz9Yy8Xx.js" },
        { bytes: 249_800, file: "assets/index-QrStUvWx.js" },
        { bytes: 2000, file: "assets/trades-filters-Mn0pQ1rS.js" },
        { bytes: 22_400, file: "assets/index-CsxXUdTP.css" },
      ],
      js: 253_100,
      route: "/",
    };
    const [line] = verdict([grown], { "/": { css: 30, js: 250 } }, history).lines;
    expect(line).toBe(
      "ERROR / loads 253.1 kB of JavaScript gzipped, over its budget of 250 kB; its largest scripts are assets/index-QrStUvWx.js 249.8 kB (the entry, which every route loads), assets/trades-filters-Mn0pQ1rS.js 2.0 kB and assets/home-Zz9Yy8Xx.js 1.3 kB; since it last passed, on 2026-12-01, assets/index-*.js grew 6.3 kB and assets/trades-filters-*.js is new at 2.0 kB: move each value import out of src/routes.ts and the modules it imports, as a filter's options read from the generated client, which puts code in the entry that a lazy page would load only when it opens, or raise the route's budget in vite.config.ts if the page needs it all.",
    );
  });

  test("holds a route the budget does not name to the largest it gives, and names the line to add when over", () => {
    const weights = [
      weightOf("/trades", { css: 20_000, js: 190_000 }),
      weightOf("/blotter", { css: 20_000, js: 401_000 }),
    ];
    expect(verdict(weights, budget).lines).toStrictEqual([
      "/trades   JS 190.0 of 200 kB, CSS 20.0 of 25 kB, gzipped, by the app's largest budget, as it has none of its own",
      'ERROR /blotter has no budget of its own and loads 401.0 kB of JavaScript gzipped, over the app\'s largest, 200 kB, which holds such a route; its largest scripts are assets/blotter-Ab3dE6gH.js 401.0 kB: give it a budget in vite.config.ts, as "/blotter": { css: 30, js: 430 }, if the page needs it all, or load what it does not show at first through a lazy import.',
    ]);
  });
});

describe(entryScripts, () => {
  test("reads the scripts index.html loads, which every route loads", () => {
    expect(
      entryScripts(
        '<head><script>inline()</script><script type="module" crossorigin src="/assets/index-BH3Vat0m.js"></script></head>',
      ),
    ).toStrictEqual(["assets/index-BH3Vat0m.js"]);
  });
});

describe(notShownLine, () => {
  const snapshot = { matches: [], paths: [], resolved: false, router: true, status: "pending" };

  test("a route the router never resolved, as when the sign-in failed, fails rather than weighing the shell", () => {
    const shown = shownOf({
      ...snapshot,
      text: "The server could not be reached: check the network",
    });
    expect(notShownLine("/bonds", shown)).toBe(
      'ERROR /bonds never showed its page within 15 s, so only the shell would be weighed; the page shows "The server could not be reached, check the network": make the production build open it signed in, with windowsSignIn or anonymousSignIn in src/sign-in.ts, whose token request to another origin the budget answers, then run vp run budget again.',
    );
  });

  test("a route whose page failed, and one the router has no route for", () => {
    const resolved = { ...snapshot, resolved: true, status: "idle", text: "Something went wrong" };
    const failed = shownOf({
      ...resolved,
      matches: [
        { notFound: false, routeId: "__root__", status: "success" },
        { notFound: false, routeId: "/bonds", status: "error" },
      ],
    });
    expect(notShownLine("/bonds", failed)).toBe(
      'ERROR /bonds never showed its page, since its route /bonds ended in error; the page shows "Something went wrong": make it open in vp run shot /bonds, then run vp run budget again.',
    );
    const unmatched = shownOf({
      ...resolved,
      matches: [{ notFound: true, routeId: "__root__", status: "success" }],
    });
    expect(notShownLine("/bnods", unmatched)).toBe(
      "ERROR /bnods matches no route of the app's router, so its page never showed: name one of the router's pages in the budget in vite.config.ts, then run vp run budget again.",
    );
    expect(shownOf({ ...resolved, matches: [], paths: ["/"] })).toStrictEqual({
      kind: "shown",
      paths: ["/"],
    });
  });
});

describe(standInToken, () => {
  test("is a JWT whose payload names a user by the usual claims and expires in an hour", () => {
    const [header, payload, signature] = standInToken(Date.UTC(2026, 11, 5)).split(".");
    expect(JSON.parse(Buffer.from(header ?? "", "base64url").toString())).toStrictEqual({
      alg: "none",
      typ: "JWT",
    });
    expect(JSON.parse(Buffer.from(payload ?? "", "base64url").toString())).toMatchObject({
      exp: Date.UTC(2026, 11, 5) / 1000 + 3600,
      name: "Budget",
      sub: "budget",
    });
    expect(signature).toBe("");
  });
});
