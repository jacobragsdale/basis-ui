/* Simulated Windows sign-in and ordinary lifecycle tests in the real example app running in Chromium:
 * - 275-group user vs 3-group user (token size, Authorization header size, startup time, UserMenu open time)
 * - HTTP 431 refusal without renewal loops
 * - Ordinary fakeSignIn sign-out/sign-in cycle and windowsSignIn renewals, keys-unavailable, and silent user switching.
 * Everything here is simulated against syntheticDirectory + simulatedTokenEndpoint: no real Windows identity runs. */

import { fakeSignIn, sessionChangeEvent, windowsSignIn } from "@basis/ui";
import { simulatedTokenEndpoint, syntheticDirectory } from "@basis/ui/testing";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, test } from "vite-plus/test";
import type { RenderResult } from "vitest-browser-react";

import type { Bond, DayCount } from "#api/client.ts";
import { api, renderApp } from "#test-support.tsx";

const tokenUrl = "https://sign-in.contoso.test/token";
const conventions: DayCount[] = [{ convention: "ACT/365F", year_days: 365 }];
const bond: Bond = {
  convention: "30/360",
  coupon_rate: 0.04125,
  frequency: 2,
  issued: "2026-05-15",
  maturity: "2036-05-15",
  security_id: "US91282CRF04",
};

const directory = syntheticDirectory();

function memoryStorage(): Pick<Storage, "getItem" | "removeItem" | "setItem"> {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    removeItem: (key) => {
      items.delete(key);
    },
    setItem: (key, value) => {
      items.set(key, value);
    },
  };
}

function notification(screen: RenderResult, text: string): ReturnType<RenderResult["getByText"]> {
  return screen.getByRole("region", { name: "Notifications" }).getByText(text, { exact: true });
}

function problemResponse(status: number, type: string, title: string): Response {
  return HttpResponse.json(
    { status, title, type },
    { headers: { "content-type": "application/problem+json" }, status },
  );
}

const activeListeners: ((event: Event) => void)[] = [];

function listenSessionChanges(): unknown[] {
  const heard: unknown[] = [];
  const listener = (event: Event): void => {
    heard.push(event instanceof CustomEvent ? event.detail : undefined);
  };
  globalThis.addEventListener(sessionChangeEvent, listener);
  activeListeners.push(listener);
  return heard;
}

afterEach(() => {
  for (const listener of activeListeners.splice(0)) {
    globalThis.removeEventListener(sessionChangeEvent, listener);
  }
});

describe("275-group user vs 3-group user in the example app (simulated)", () => {
  test("measures token size, Authorization header size, startup-to-first-page, and UserMenu open time", async () => {
    const sentAuths: string[] = [];
    api.use(
      http.get("*/conventions", ({ request }) => {
        const auth = request.headers.get("authorization");
        if (auth !== null) {
          sentAuths.push(auth);
        }
        return HttpResponse.json(conventions);
      }),
      http.get("*/bonds/:security", () => HttpResponse.json(bond)),
    );

    const measure = async (
      account: string,
      displayName: string,
    ): Promise<{
      readonly tokenBytes: number;
      readonly authHeaderLineBytes: number;
      readonly firstPageMs: number;
      readonly menuOpenMs: number;
      readonly events: readonly string[];
    }> => {
      const endpoint = simulatedTokenEndpoint(directory, { account });
      const signIn = windowsSignIn({ fetch: endpoint.fetch, storage: memoryStorage(), tokenUrl });
      const startPage = performance.now();
      const { screen, reports } = await renderApp("/", signIn);
      await expect.element(screen.getByRole("cell", { name: "ACT/365F" })).toBeVisible();
      const firstPageMs = performance.now() - startPage;

      const startMenu = performance.now();
      await screen.getByRole("button", { name: displayName }).click();
      await expect.element(screen.getByRole("menu")).toBeVisible();
      const menuOpenMs = performance.now() - startMenu;

      await expect.element(screen.getByRole("menu").getByText(displayName)).toBeVisible();
      await screen.unmount();

      const token = endpoint.issued[0] ?? "";
      return {
        authHeaderLineBytes: `Authorization: Bearer ${token}`.length,
        events: reports.events,
        firstPageMs,
        menuOpenMs,
        tokenBytes: token.length,
      };
    };

    const warmup = await renderApp("/", fakeSignIn());
    await expect.element(warmup.screen.getByRole("cell", { name: "ACT/365F" })).toBeVisible();
    await warmup.screen.unmount();

    const heavy = await measure(
      directory.edgeUsers.heavyGroups.account,
      directory.edgeUsers.heavyGroups.displayName ?? "",
    );
    const few = await measure(
      directory.edgeUsers.fewGroups.account,
      directory.edgeUsers.fewGroups.displayName ?? "",
    );

    expect(heavy.tokenBytes).toBeGreaterThan(8192);
    expect(heavy.authHeaderLineBytes).toBeGreaterThan(8192);
    expect(heavy.firstPageMs).toBeLessThan(5000);
    expect(heavy.menuOpenMs).toBeLessThan(2000);
    expect(few.tokenBytes).toBeLessThan(1024);
    expect(few.authHeaderLineBytes).toBeLessThan(1024);
    expect(heavy.events).toContain("sign-in.large-token");
    expect(few.events).not.toContain("sign-in.large-token");
    expect(sentAuths.some((header) => header.length > 8192)).toBe(true);
    expect(sentAuths.some((header) => header.length < 1024)).toBe(true);
  });

  test("HTTP 431 from a proxy shows an actionable error, never loops renewing, and keeps the user signed in", async () => {
    const endpoint = simulatedTokenEndpoint(directory, {
      account: directory.edgeUsers.heavyGroups.account,
    });
    api.use(
      http.get(
        "*/conventions",
        () => new HttpResponse("Request Header Fields Too Large", { status: 431 }),
      ),
    );
    const signIn = windowsSignIn({ fetch: endpoint.fetch, storage: memoryStorage(), tokenUrl });
    const { screen } = await renderApp("/", signIn);
    await expect
      .element(screen.getByRole("alert", { name: "The request headers are too large" }))
      .toBeVisible();
    expect(endpoint.calls).toHaveLength(1);
    await expect.element(screen.getByRole("button", { name: "Nadia Voss" })).toBeVisible();
  });
});

describe("ordinary sign-in, sign-out, renewals, and user switching (simulated)", () => {
  test("fakeSignIn: sign out to anonymous, sign in again, cache dropped each time, basis:sessionchange raised", async () => {
    const authHeaders: (string | null)[] = [];
    api.use(
      http.get("*/conventions", ({ request }) => {
        authHeaders.push(request.headers.get("authorization"));
        return HttpResponse.json(conventions);
      }),
    );
    const heard = listenSessionChanges();
    const { screen } = await renderApp("/", fakeSignIn());

    await expect.element(screen.getByRole("cell", { name: "ACT/365F" })).toBeVisible();
    expect(heard).toStrictEqual([]);
    expect(authHeaders).toHaveLength(1);
    expect(authHeaders[0]?.startsWith("Bearer ")).toBe(true);

    await screen.getByRole("button", { name: "Dev User" }).click();
    await screen.getByRole("menuitem", { name: "Sign out" }).click();
    await expect.element(screen.getByRole("button", { name: "Signed out" })).toBeVisible();
    await expect.poll(() => authHeaders.length).toBe(2);
    expect(authHeaders[1]).toBeNull();
    expect(heard).toStrictEqual([{ userId: null }]);

    await screen.getByRole("button", { name: "Signed out" }).click();
    await screen.getByRole("menuitem", { name: "Sign in" }).click();
    await expect.element(screen.getByRole("button", { name: "Dev User" })).toBeVisible();
    await expect.poll(() => authHeaders.length).toBe(3);
    expect(authHeaders[2]?.startsWith("Bearer ")).toBe(true);
    expect(heard).toStrictEqual([{ userId: null }, { userId: "dev-user" }]);
  });

  test("windowsSignIn: disabled account during later renewal signs user out and keeps clear 403 error on retry", async () => {
    const endpoint = simulatedTokenEndpoint(directory, {
      account: directory.edgeUsers.fewGroups.account,
    });
    api.use(
      http.get("*/conventions", ({ request }) => {
        if (request.headers.get("authorization") !== null) {
          endpoint.setAccount(directory.edgeUsers.disabled.account);
          return problemResponse(401, "invalid-token", "The bearer token is not valid");
        }
        return HttpResponse.json(conventions);
      }),
    );
    const signIn = windowsSignIn({ fetch: endpoint.fetch, storage: memoryStorage(), tokenUrl });
    const { screen } = await renderApp("/", signIn);

    await expect.element(notification(screen, "Your session has expired")).toBeVisible();
    await notification(screen, "Sign in again").click();
    await expect.element(notification(screen, "Could not sign in")).toBeVisible();
    await expect
      .element(screen.getByRole("region", { name: "Notifications" }).getByText(/403/u))
      .toBeVisible();
  });

  test("windowsSignIn: keys-unavailable 503 retries and never signs the user out", async () => {
    const endpoint = simulatedTokenEndpoint(directory, {
      account: directory.edgeUsers.fewGroups.account,
    });
    let attempts = 0;
    api.use(
      http.get("*/conventions", () => {
        attempts += 1;
        return attempts === 1
          ? problemResponse(503, "keys-unavailable", "The sign-in system's keys are unavailable")
          : HttpResponse.json(conventions);
      }),
    );
    const signIn = windowsSignIn({ fetch: endpoint.fetch, storage: memoryStorage(), tokenUrl });
    const { screen } = await renderApp("/", signIn);

    await expect
      .element(screen.getByRole("cell", { name: "ACT/365F" }), { timeout: 4000 })
      .toBeVisible();
    expect(attempts).toBe(2);
    await expect.element(screen.getByRole("button", { name: "Owen Brennan" })).toBeVisible();
  });

  test("windowsSignIn: person changing between renewals updates UserMenu, drops cache, and raises basis:sessionchange", async () => {
    const endpoint = simulatedTokenEndpoint(directory, {
      account: directory.edgeUsers.fewGroups.account,
    });
    const heard = listenSessionChanges();
    let bondCalls = 0;
    api.use(
      http.get("*/conventions", () => HttpResponse.json(conventions)),
      http.get("*/bonds/:security", () => {
        bondCalls += 1;
        if (bondCalls === 1) {
          endpoint.setAccount(directory.edgeUsers.nonAscii.account);
          return problemResponse(401, "invalid-token", "The bearer token is not valid");
        }
        return HttpResponse.json(bond);
      }),
    );

    const signIn = windowsSignIn({ fetch: endpoint.fetch, storage: memoryStorage(), tokenUrl });
    const { screen } = await renderApp("/bonds/US91282CRF04", signIn);

    await expect
      .element(screen.getByRole("button", { name: "Åsa Lindström-Łukasz" }))
      .toBeVisible();
    await expect.element(screen.getByText("Issued 2026-05-15, matures 2036-05-15")).toBeVisible();
    expect(heard).toStrictEqual([{ userId: directory.edgeUsers.nonAscii.account }]);
  });
});
