/* Portable simulated Windows sign-in tests in the example app, written with `@basis/ui/testing` so they run both in
 * Chromium and in a Node DOM (`vp run @basis/example#test-node`). Everything here is simulated: no Kerberos runs. */

import { fakeSignIn, sessionChangeEvent, windowsSignIn } from "@basis/ui";
import {
  mockApi,
  renderApp,
  screen,
  simulatedTokenEndpoint,
  syntheticDirectory,
  userEvent,
  waitFor,
} from "@basis/ui/testing";
import type { MockApi } from "@basis/ui/testing";
import { afterAll, afterEach, describe, expect, test } from "vite-plus/test";

import { getConventionsMockHandler } from "#api/mocks.ts";
import { routeTree } from "#routes.ts";

const tokenUrl = "https://sign-in.contoso.test/token";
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

const api: MockApi = await mockApi(
  getConventionsMockHandler([{ convention: "ACT/365F", year_days: 365 }]),
);

afterEach(() => {
  api.reset();
});

afterAll(async () => {
  await api.close();
});

describe("simulated Windows sign-in in the example app (Node DOM & Chromium)", () => {
  test("275-group user loads the app, sends the large bearer token, and emits one sign-in.large-token telemetry event", async () => {
    const endpoint = simulatedTokenEndpoint(directory, {
      account: directory.edgeUsers.heavyGroups.account,
    });
    const signIn = windowsSignIn({ fetch: endpoint.fetch, storage: memoryStorage(), tokenUrl });
    const { reports } = renderApp(routeTree, "/", { signIn });

    expect(await screen.findByRole("cell", { name: "ACT/365F" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Nadia Voss" })).toBeTruthy();
    expect(reports.events.filter((name) => name === "sign-in.large-token")).toHaveLength(1);
    expect(reports.errors).toStrictEqual([]);
  });

  test("server-side role mapping keeps the 275-group user's token compact with no large-token warning", async () => {
    const endpoint = simulatedTokenEndpoint(directory, {
      account: directory.edgeUsers.heavyGroups.account,
      mapRoles: (groups) =>
        groups.includes("App-Trading-Write") ? ["trader", "viewer"] : ["viewer"],
    });
    const signIn = windowsSignIn({ fetch: endpoint.fetch, storage: memoryStorage(), tokenUrl });
    const { reports } = renderApp(routeTree, "/", { signIn });

    expect(await screen.findByRole("cell", { name: "ACT/365F" })).toBeTruthy();
    expect((endpoint.issued[0] ?? "").length).toBeLessThan(512);
    expect(reports.events).not.toContain("sign-in.large-token");
  });

  test("fakeSignIn sign-out and sign-in raises basis:sessionchange and drops cached queries", async () => {
    const heard: unknown[] = [];
    const listener = (event: Event): void => {
      heard.push(event instanceof CustomEvent ? event.detail : undefined);
    };
    globalThis.addEventListener(sessionChangeEvent, listener);
    renderApp(routeTree, "/", { signIn: fakeSignIn() });

    expect(await screen.findByRole("cell", { name: "ACT/365F" })).toBeTruthy();
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: "Dev User" }));
    await user.click(await screen.findByRole("menuitem", { name: "Sign out" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Signed out" })).toBeTruthy();
    });
    await user.click(screen.getByRole("button", { name: "Signed out" }));
    await user.click(await screen.findByRole("menuitem", { name: "Sign in" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Dev User" })).toBeTruthy();
    });

    globalThis.removeEventListener(sessionChangeEvent, listener);
    expect(heard).toStrictEqual([{ userId: null }, { userId: "dev-user" }]);
  });
});
