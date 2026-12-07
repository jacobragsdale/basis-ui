/* The browser's part of `vp run budget`: a page of the production build opened as a signed-in user opens it, and
 * whether the route's own page then showed.
 *
 * The build signs in as it ships, with `windowsSignIn` against the firm's endpoint, which a desktop or CI cannot
 * reach, so the shell would show its sign-in error and load no page's code. The budget answers every request the page
 * makes to another origin, as the token endpoint is, with a token for a stand-in user, as text, which `windowsSignIn`
 * takes whatever field the endpoint's JSON would hold it in; any other request to another origin is refused, so
 * nothing leaves the machine. An app on `anonymousSignIn()` asks for none.
 *
 * Its page showed when the app's TanStack Router, which it puts on `self.__TSR_ROUTER__` as it is made, has resolved
 * the route and loaded each of its matches, the page's lazy component among them. A route that never gets there, as
 * when the sign-in fails, the route matches nothing or its page throws, fails with an `ERROR` line rather than
 * weighing only what loads before the page. */

import type { BrowserContext, Page } from "playwright";

import { ignored } from "./installed.ts";

const millisecondsPerSecond = 1000;

/** A part of a JWT: `value` as JSON, in base64url. */
function jwtPart(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

/** A stand-in user's token: unsigned, which `windowsSignIn` never checks, holding the usual names of the user's id,
 * name, email and roles, and expiring in an hour. */
function standInToken(now = Date.now()): string {
  const hour = 3600;
  const claims = {
    email: "budget@example.com",
    exp: Math.floor(now / millisecondsPerSecond) + hour,
    name: "Budget",
    oid: "budget",
    preferred_username: "budget@example.com",
    roles: [],
    sub: "budget",
    unique_name: "budget",
    upn: "budget@example.com",
  };
  return `${jwtPart({ alg: "none", typ: "JWT" })}.${jwtPart(claims)}.`;
}

/** Answers each sign-in token fetch — cross-origin (firm central issuer) or same-origin `requestToken` under `/api/`
 * (`Accept: application/json, text/plain`) — with the stand-in's token; any other cross-origin request is refused. */
async function answerSignIn(context: BrowserContext, origin: string): Promise<void> {
  const token = standInToken();
  const headers = {
    "access-control-allow-credentials": "true",
    "access-control-allow-headers": "*",
    "access-control-allow-methods": "GET, POST",
    "access-control-allow-origin": origin,
  };
  await context.route(
    (url) => url.origin !== origin || url.pathname.startsWith("/api/"),
    async (route) => {
      const request = route.request();
      const sameOrigin = new URL(request.url()).origin === origin;
      if (sameOrigin && request.headers()["accept"] !== "application/json, text/plain") {
        await route.fallback();
        return;
      }
      if (!["fetch", "xhr"].includes(request.resourceType())) {
        await route.abort();
        return;
      }
      const noContent = 204;
      await (request.method() === "OPTIONS"
        ? route.fulfill({ headers, status: noContent })
        : route.fulfill({ body: token, contentType: "text/plain", headers }));
    },
  );
}

/** How the route came out in the page: shown, or why not, with the text the page shows. */
type Shown =
  | { readonly kind: "shown"; readonly paths: readonly string[] }
  | { readonly kind: "noRouter"; readonly text: string }
  | { readonly kind: "unresolved"; readonly text: string }
  | {
      readonly kind: "failed";
      readonly routeId: string;
      readonly status: string;
      readonly text: string;
    };

/** How long the router may take to resolve the route once the page has loaded. */
const resolveMs = 15_000;
/** The most of the page's text an `ERROR` line quotes. */
const mostText = 120;

/** What the page holds of the router, as the page reads it. */
interface RouterSnapshot {
  /** The page's alert or first heading, else its text: what a person sees first. */
  readonly text: string;
  readonly router: boolean;
  readonly paths: readonly string[];
  readonly status: unknown;
  readonly resolved: boolean;
  readonly matches: readonly {
    readonly routeId: unknown;
    readonly status: unknown;
    readonly notFound: boolean;
  }[];
}

/** The router the page made, and what the page shows, read in the page. */
async function snapshot(page: Page): Promise<RouterSnapshot> {
  const text = await page.evaluate(() =>
    (document.querySelector("[role=alert], h1, h2, h3") ?? document.body).textContent.trim(),
  );
  const read = await page.evaluate((): Omit<RouterSnapshot, "text"> => {
    const router: unknown = Reflect.get(globalThis, "__TSR_ROUTER__");
    if (typeof router !== "object" || router === null) {
      return { matches: [], paths: [], resolved: false, router: false, status: null };
    }
    const byPath: unknown = Reflect.get(router, "routesByPath");
    const state: unknown = Reflect.get(router, "state");
    const held = typeof state === "object" && state !== null ? state : {};
    const matches: unknown = Reflect.get(held, "matches");
    const status: unknown = Reflect.get(held, "status");
    return {
      matches: (Array.isArray(matches) ? matches : []).map((match: unknown) => {
        const one = typeof match === "object" && match !== null ? match : {};
        const routeId: unknown = Reflect.get(one, "routeId");
        const matchStatus: unknown = Reflect.get(one, "status");
        return {
          notFound: Reflect.get(one, "globalNotFound") === true,
          routeId,
          status: matchStatus,
        };
      }),
      paths: typeof byPath === "object" && byPath !== null ? Object.keys(byPath) : [],
      resolved: Reflect.get(held, "resolvedLocation") !== undefined,
      router: true,
      status,
    };
  });
  return { ...read, text };
}

/** How the route came out, from what the page holds of its router. */
function shownOf({ matches, paths, resolved, router, status, text: full }: RouterSnapshot): Shown {
  const text = full.length > mostText ? `${full.slice(0, mostText)}...` : full;
  if (!router) {
    return { kind: "noRouter", text };
  }
  if (status !== "idle" || !resolved) {
    return { kind: "unresolved", text };
  }
  const failed = matches.find((match) => match.status !== "success" || match.notFound);
  if (failed === undefined) {
    return { kind: "shown", paths };
  }
  return {
    kind: "failed",
    routeId: String(failed.routeId),
    status: failed.notFound ? "notFound" : String(failed.status),
    text,
  };
}

/** Waits for the router to resolve the route, at most `resolveMs`, and says how it came out. */
async function shownState(page: Page): Promise<Shown> {
  await page
    .waitForFunction(
      () => {
        const router: unknown = Reflect.get(globalThis, "__TSR_ROUTER__");
        const state: unknown =
          typeof router === "object" && router !== null ? Reflect.get(router, "state") : undefined;
        return (
          typeof state === "object" &&
          state !== null &&
          Reflect.get(state, "status") === "idle" &&
          Reflect.get(state, "resolvedLocation") !== undefined
        );
      },
      undefined,
      { timeout: resolveMs },
    )
    .catch(ignored);
  return shownOf(await snapshot(page));
}

/** Text the page shows, quoted in an `ERROR` line, without the separators that start a line's fix. */
function quoted(text: string): string {
  return `"${text.replaceAll(/[:;] /gu, ", ")}"`;
}

/** The `ERROR` line of a route whose page never showed, or nothing for one that did. */
function notShownLine(route: string, shown: Shown): string | undefined {
  const then = "then run vp run budget again";
  switch (shown.kind) {
    case "shown": {
      return undefined;
    }
    case "noRouter": {
      return `ERROR ${route} made no TanStack Router, so its page never showed and only what loads before it would be weighed; the page shows ${quoted(shown.text)}: open the route with vp run shot ${route} and fix what stops the app, ${then}.`;
    }
    case "unresolved": {
      return `ERROR ${route} never showed its page within ${String(resolveMs / millisecondsPerSecond)} s, so only the shell would be weighed; the page shows ${quoted(shown.text)}: make the production build open it signed in, with windowsSignIn or anonymousSignIn in src/sign-in.ts, whose token request to another origin the budget answers, ${then}.`;
    }
    case "failed": {
      return shown.status === "notFound"
        ? `ERROR ${route} matches no route of the app's router, so its page never showed: name one of the router's pages in the budget in vite.config.ts, ${then}.`
        : `ERROR ${route} never showed its page, since its route ${shown.routeId} ended in ${shown.status}; the page shows ${quoted(shown.text)}: make it open in vp run shot ${route}, ${then}.`;
    }
    default: {
      return shown satisfies never;
    }
  }
}

export { answerSignIn, notShownLine, shownOf, shownState, standInToken };
export type { RouterSnapshot, Shown };
