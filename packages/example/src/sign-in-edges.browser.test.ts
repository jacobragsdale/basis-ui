/* Empty, missing, non-ASCII, very long, malformed, refused (401/403), and corrupt-storage identity tests in the
 * example app running in Chromium. Everything here is simulated against syntheticDirectory + simulatedTokenEndpoint. */

import { windowsSignIn } from "@basis/ui";
import { simulatedTokenEndpoint, syntheticDirectory } from "@basis/ui/testing";
import { http, HttpResponse } from "msw";
import { describe, expect, test } from "vite-plus/test";

import type { DayCount } from "#api/client.ts";
import { api, renderApp } from "#test-support.tsx";

const tokenUrl = "https://sign-in.contoso.test/token";
const conventions: DayCount[] = [{ convention: "ACT/365F", year_days: 365 }];
const directory = syntheticDirectory();

function memoryStorage(
  initial?: Readonly<Record<string, string>>,
): Pick<Storage, "getItem" | "removeItem" | "setItem"> {
  const items = new Map<string, string>(Object.entries(initial ?? {}));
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

const noSubPayload = btoa(JSON.stringify({ name: "Nameless Subject" }))
  .replaceAll("+", "-")
  .replaceAll("/", "_")
  .replaceAll("=", "");

describe("empty, missing, and malformed identities in the example app (simulated)", () => {
  test("no groups: shell starts, page loads, and user menu opens cleanly", async () => {
    api.use(http.get("*/conventions", () => HttpResponse.json(conventions)));
    const endpoint = simulatedTokenEndpoint(directory, {
      account: directory.edgeUsers.noGroups.account,
    });
    const { screen } = await renderApp(
      "/",
      windowsSignIn({ fetch: endpoint.fetch, storage: memoryStorage(), tokenUrl }),
    );
    await expect.element(screen.getByRole("cell", { name: "ACT/365F" })).toBeVisible();
    await screen.getByRole("button", { name: "Tessa Marlow" }).click();
    await expect.element(screen.getByRole("menu").getByText("Tessa Marlow")).toBeVisible();
  });

  test("no display name: menu trigger and header show the Windows account id", async () => {
    api.use(http.get("*/conventions", () => HttpResponse.json(conventions)));
    const endpoint = simulatedTokenEndpoint(directory, {
      account: directory.edgeUsers.noDisplayName.account,
    });
    const { screen } = await renderApp(
      "/",
      windowsSignIn({ fetch: endpoint.fetch, storage: memoryStorage(), tokenUrl }),
    );
    const trigger = screen.getByRole("button", {
      name: directory.edgeUsers.noDisplayName.account,
    });
    await expect.element(trigger).toBeVisible();
    await trigger.click();
    await expect
      .element(screen.getByRole("menu").getByText(directory.edgeUsers.noDisplayName.account))
      .toBeVisible();
  });

  test("no email: menu shows display name and omits email cleanly", async () => {
    api.use(http.get("*/conventions", () => HttpResponse.json(conventions)));
    const endpoint = simulatedTokenEndpoint(directory, {
      account: directory.edgeUsers.noEmail.account,
    });
    const { screen } = await renderApp(
      "/",
      windowsSignIn({ fetch: endpoint.fetch, storage: memoryStorage(), tokenUrl }),
    );
    await screen.getByRole("button", { name: "Mira Kestrel" }).click();
    const menu = screen.getByRole("menu");
    await expect.element(menu.getByText("Mira Kestrel")).toBeVisible();
    expect(menu.element().textContent).not.toContain("undefined");
  });

  test("non-ASCII display name decodes cleanly from UTF-8 JWT", async () => {
    api.use(http.get("*/conventions", () => HttpResponse.json(conventions)));
    const endpoint = simulatedTokenEndpoint(directory, {
      account: directory.edgeUsers.nonAscii.account,
    });
    const { screen } = await renderApp(
      "/",
      windowsSignIn({ fetch: endpoint.fetch, storage: memoryStorage(), tokenUrl }),
    );
    await expect
      .element(screen.getByRole("button", { name: "Åsa Lindström-Łukasz" }))
      .toBeVisible();
  });

  test("very long name and account stay inside the sidebar footer and show full name inside the menu", async () => {
    api.use(http.get("*/conventions", () => HttpResponse.json(conventions)));
    const longUser = directory.edgeUsers.veryLong;
    const endpoint = simulatedTokenEndpoint(directory, { account: longUser.account });
    const { screen } = await renderApp(
      "/",
      windowsSignIn({ fetch: endpoint.fetch, storage: memoryStorage(), tokenUrl }),
    );
    const trigger = screen.getByRole("button", { name: longUser.displayName ?? "" });
    await expect.element(trigger).toBeVisible();
    const footer = document.querySelector('[data-slot="sidebar-footer"]');
    const footerRect = footer?.getBoundingClientRect();
    const triggerRect = trigger.element().getBoundingClientRect();
    expect(footerRect).toBeDefined();
    expect(triggerRect.right).toBeLessThanOrEqual((footerRect?.right ?? 0) + 1);
    await trigger.click();
    await expect
      .element(screen.getByRole("menu").getByText(longUser.displayName ?? ""))
      .toBeVisible();
  });

  test.each([
    ["no subject", () => new Response(`eyJhbGciOiJub25lIn0.${noSubPayload}.sig`), /claim sub/iu],
    ["non-token text", () => new Response("<html>not a token</html>"), /answered a token/iu],
    ["empty text", () => new Response(""), /answered no token/iu],
    [
      "empty json",
      () => new Response("", { headers: { "content-type": "application/json" } }),
      /answered no token/iu,
    ],
  ])(
    "malformed endpoint answer (%s) shows an actionable startup error with Try again",
    async (_label, answer, pattern) => {
      const signIn = windowsSignIn({
        fetch: async () => Promise.resolve(answer()),
        storage: memoryStorage(),
        tokenUrl,
      });
      const { screen } = await renderApp("/", signIn);
      await expect.element(screen.getByRole("alert")).toBeVisible();
      expect(screen.getByRole("alert").element().textContent).toMatch(pattern);
      await expect.element(screen.getByRole("button", { name: "Try again" })).toBeVisible();
    },
  );

  test.each([
    ["unknown account (401)", directory.edgeUsers.unknownAccount, /401/u],
    ["disabled account (403)", directory.edgeUsers.disabled.account, /403/u],
  ])("%s at startup shows clear error and recovers on Try again", async (_label, account, code) => {
    api.use(http.get("*/conventions", () => HttpResponse.json(conventions)));
    const endpoint = simulatedTokenEndpoint(directory, { account });
    const signIn = windowsSignIn({ fetch: endpoint.fetch, storage: memoryStorage(), tokenUrl });
    const { screen } = await renderApp("/", signIn);
    await expect.element(screen.getByRole("alert", { name: "Could not sign in" })).toBeVisible();
    expect(screen.getByRole("alert").element().textContent).toMatch(code);

    endpoint.setAccount(directory.edgeUsers.fewGroups.account);
    await screen.getByRole("button", { name: "Try again" }).click();
    await expect.element(screen.getByRole("cell", { name: "ACT/365F" })).toBeVisible();
    await expect.element(screen.getByRole("button", { name: "Owen Brennan" })).toBeVisible();
  });

  test("storage holding garbage or another user's stale token at startup recovers to the current keyboard user", async () => {
    api.use(http.get("*/conventions", () => HttpResponse.json(conventions)));
    const endpoint = simulatedTokenEndpoint(directory, {
      account: directory.edgeUsers.fewGroups.account,
    });

    const garbageApp = await renderApp(
      "/",
      windowsSignIn({
        fetch: endpoint.fetch,
        storage: memoryStorage({ "basis-ui-token": "corrupt-token-garbage" }),
        tokenUrl,
      }),
    );
    await expect
      .element(garbageApp.screen.getByRole("button", { name: "Owen Brennan" }))
      .toBeVisible();
    await garbageApp.screen.unmount();

    const expiredPayload = btoa(
      JSON.stringify({ exp: 100, name: "Old Colleague", sub: String.raw`CONTOSO\old.colleague` }),
    )
      .replaceAll("+", "-")
      .replaceAll("/", "_")
      .replaceAll("=", "");
    const staleApp = await renderApp(
      "/",
      windowsSignIn({
        fetch: endpoint.fetch,
        storage: memoryStorage({ "basis-ui-token": `eyJhbGciOiJub25lIn0.${expiredPayload}.sig` }),
        tokenUrl,
      }),
    );
    await expect
      .element(staleApp.screen.getByRole("button", { name: "Owen Brennan" }))
      .toBeVisible();
    await staleApp.screen.unmount();
  });
});
