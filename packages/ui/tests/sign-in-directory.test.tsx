// @vitest-environment happy-dom
/* Simulated BasisApp shell and UserMenu tests against the synthetic directory: startup refusals, silent user changes
 * on proactive and reactive renewal, HTTP 431, large-token telemetry, and UserMenu truncation/identity header. */

import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { createMemoryHistory, createRootRoute, createRouter } from "@tanstack/react-router";
import type { AnyRouter } from "@tanstack/react-router";
import type { ReactElement } from "react";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";

import {
  apiFetch,
  ApiError,
  BasisApp,
  createQueryClient,
  describeError,
  fakeSignIn,
  sessionChangeEvent,
  UserMenu,
  useUser,
  windowsSignIn,
} from "#index.ts";
import type { Telemetry } from "#index.ts";
import { shouldRetry } from "#shell/query-client.ts";
import { simulatedTokenEndpoint } from "./directory/simulated-token-endpoint.ts";
import { syntheticDirectory } from "./directory/synthetic-directory.ts";

const tokenUrl = "https://sign-in.contoso.test/token";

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

function routerOf(component: () => ReactElement): AnyRouter {
  return createRouter({
    history: createMemoryHistory({ initialEntries: ["/"] }),
    routeTree: createRootRoute({ component }),
  });
}

function recordingTelemetry(): {
  readonly events: { readonly name: string; readonly attributes: Record<string, unknown> }[];
  readonly errors: { readonly error: unknown; readonly source: unknown }[];
  readonly telemetry: Telemetry;
} {
  const events: { readonly name: string; readonly attributes: Record<string, unknown> }[] = [];
  const errors: { readonly error: unknown; readonly source: unknown }[] = [];
  const timings: string[] = [];
  const telemetry: Telemetry = {
    error: (error, attributes = {}) => {
      errors.push({ error, source: attributes["source"] });
    },
    event: (name, attributes = {}) => {
      events.push({ attributes: { ...attributes }, name });
    },
    timing: (name) => {
      timings.push(name);
    },
  };
  return { errors, events, telemetry };
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("sign-in shell behaviour and UserMenu (simulated)", () => {
  test("startup refusal (403) shows a clear sign-in error instead of 'Something went wrong', with Try again recovery", async () => {
    const directory = syntheticDirectory();
    const endpoint = simulatedTokenEndpoint(directory, {
      account: directory.edgeUsers.disabled.account,
    });
    const signIn = windowsSignIn({ fetch: endpoint.fetch, storage: memoryStorage(), tokenUrl });
    const { telemetry } = recordingTelemetry();

    render(
      <BasisApp
        router={routerOf(() => {
          const user = useUser();
          return <p>Signed in as {user?.name}</p>;
        })}
        signIn={signIn}
        telemetry={telemetry}
      />,
    );

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Could not sign in");
    expect(alert.textContent).not.toContain("Something went wrong");
    expect(alert.textContent).toMatch(/403|disabled|access/iu);

    endpoint.setAccount(directory.edgeUsers.fewGroups.account);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Signed in as Owen Brennan")).toBeTruthy();
  });

  test("proactive renewal that returns a different person updates useUser, drops cached queries, and raises basis:sessionchange", async () => {
    const directory = syntheticDirectory();
    let clockMs = Date.UTC(2026, 11, 12, 12, 0, 0);
    const endpoint = simulatedTokenEndpoint(directory, {
      account: directory.edgeUsers.fewGroups.account,
      now: () => clockMs,
      ttlSeconds: 600,
    });
    const signIn = windowsSignIn({
      fetch: endpoint.fetch,
      renewBefore: 300,
      storage: memoryStorage(),
      tokenUrl,
    });
    const queryClient = createQueryClient();
    const heard: unknown[] = [];
    const listener = (event: Event): void => {
      heard.push(event instanceof CustomEvent ? event.detail : undefined);
    };
    globalThis.addEventListener(sessionChangeEvent, listener);

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Promise.resolve(Response.json({ ok: true }))),
    );

    render(
      <BasisApp
        queryClient={queryClient}
        router={routerOf(() => {
          const user = useUser();
          return <p data-testid="who">{user?.name ?? "nobody"}</p>;
        })}
        signIn={signIn}
        telemetry={recordingTelemetry().telemetry}
      />,
    );

    expect(await screen.findByText("Owen Brennan")).toBeTruthy();
    queryClient.setQueryData(["positions"], { owner: "owen" });

    clockMs += 400_000;
    endpoint.setAccount(directory.edgeUsers.nonAscii.account);
    await apiFetch("/positions");

    await waitFor(() => {
      expect(screen.getByTestId("who").textContent).toBe("Åsa Lindström-Łukasz");
    });
    expect(heard).toStrictEqual([{ userId: directory.edgeUsers.nonAscii.account }]);
    expect(queryClient.getQueryData(["positions"])).toBeUndefined();
    globalThis.removeEventListener(sessionChangeEvent, listener);
  });

  test("invalid-token renewal that returns a different person updates useUser and raises basis:sessionchange", async () => {
    const directory = syntheticDirectory();
    const endpoint = simulatedTokenEndpoint(directory, {
      account: directory.edgeUsers.fewGroups.account,
    });
    const signIn = windowsSignIn({
      fetch: endpoint.fetch,
      storage: memoryStorage(),
      tokenUrl,
    });
    const heard: unknown[] = [];
    const listener = (event: Event): void => {
      heard.push(event instanceof CustomEvent ? event.detail : undefined);
    };
    globalThis.addEventListener(sessionChangeEvent, listener);

    let apiCalls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        apiCalls += 1;
        if (apiCalls === 1) {
          endpoint.setAccount(directory.edgeUsers.noEmail.account);
          return Promise.resolve(
            Response.json(
              { status: 401, title: "The bearer token is not valid", type: "invalid-token" },
              { headers: { "content-type": "application/problem+json" }, status: 401 },
            ),
          );
        }
        return Promise.resolve(Response.json({ ok: true }));
      }),
    );

    render(
      <BasisApp
        router={routerOf(() => {
          const user = useUser();
          return <p data-testid="who">{user?.name ?? "nobody"}</p>;
        })}
        signIn={signIn}
        telemetry={recordingTelemetry().telemetry}
      />,
    );

    expect(await screen.findByText("Owen Brennan")).toBeTruthy();
    await apiFetch("/positions");

    await waitFor(() => {
      expect(screen.getByTestId("who").textContent).toBe("Mira Kestrel");
    });
    expect(heard).toStrictEqual([{ userId: directory.edgeUsers.noEmail.account }]);
    globalThis.removeEventListener(sessionChangeEvent, listener);
  });

  test("HTTP 431 is described clearly, never retries, never loops renewing, and large tokens raise one telemetry event", async () => {
    const directory = syntheticDirectory();
    const endpoint = simulatedTokenEndpoint(directory, {
      account: directory.edgeUsers.heavyGroups.account,
    });
    const signIn = windowsSignIn({
      fetch: endpoint.fetch,
      storage: memoryStorage(),
      tokenUrl,
    });
    const { events, telemetry } = recordingTelemetry();

    const error431 = new ApiError(
      431,
      { status: 431, type: "about:blank" },
      "Request failed with status 431",
    );
    expect(shouldRetry(0, error431)).toBe(false);
    const described = describeError(error431);
    expect(described.title).toBe("The request headers are too large");
    expect(described.detail).toMatch(/token|role|group/iu);

    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        Promise.resolve(new Response("Request Header Fields Too Large", { status: 431 })),
      ),
    );

    render(
      <BasisApp
        router={routerOf(() => (
          <p>Ready</p>
        ))}
        signIn={signIn}
        telemetry={telemetry}
      />,
    );
    await screen.findByText("Ready");

    await expect(apiFetch("/a")).rejects.toMatchObject({ status: 431 });
    await expect(apiFetch("/b")).rejects.toMatchObject({ status: 431 });
    expect(endpoint.calls).toHaveLength(1);

    const largeTokenEvents = events.filter((event) => event.name === "sign-in.large-token");
    expect(largeTokenEvents).toHaveLength(1);
    expect(Number(largeTokenEvents[0]?.attributes["authorizationBytes"])).toBeGreaterThan(8192);
    expect(String(largeTokenEvents[0]?.attributes["recommendation"])).toMatch(/role/iu);
  });

  test("UserMenu truncates very long trigger names and shows full name without blank email when email is missing", async () => {
    const directory = syntheticDirectory();
    const { veryLong } = directory.edgeUsers;
    const displayName = veryLong.displayName ?? veryLong.account;
    const signIn = fakeSignIn({
      user: { id: veryLong.account, name: displayName, roles: [] },
    });
    render(
      <BasisApp
        router={routerOf(() => (
          <UserMenu />
        ))}
        signIn={signIn}
        telemetry={recordingTelemetry().telemetry}
      />,
    );
    const trigger = await screen.findByRole("button", { name: displayName });
    expect(trigger.querySelector(".truncate")).not.toBeNull();
    fireEvent.click(trigger);
    await waitFor(() => {
      const menu = screen.getByRole("menu");
      expect(within(menu).getByText(displayName)).toBeTruthy();
      expect(menu.textContent).not.toContain("undefined");
    });
  });
});
