// @vitest-environment happy-dom
/* A page's breadcrumb from its data renders the breadcrumbs again and not the shell round them: AppShell holds the
 * breadcrumb in a provider of its own, and keeps the tab's title from a leaf, so its sidebar and command palette are
 * left alone as a page's query arrives. */

import { act, cleanup, render, screen } from "@testing-library/react";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import { useState } from "react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";

import { AppShell, BasisApp, Button, Page, fakeSignIn } from "#index.ts";

const counted = vi.hoisted(() => ({ shells: 0 }));

// The shell itself reads the page's commands, once a render.
vi.mock(import("#components/command-palette-context.ts"), async (importOriginal) => {
  const original = await importOriginal();
  const usePageCommandList: typeof original.usePageCommandList = () => {
    counted.shells += 1;
    return original.usePageCommandList();
  };
  return { ...original, usePageCommandList };
});

afterEach(() => {
  cleanup();
});

/** A bond's page, whose name arrives after it opens, as a query's would. */
function BondPage(): ReactElement {
  const [name, setName] = useState<string | undefined>();
  return (
    <Page title="Bond" breadcrumb={name}>
      <Button
        onClick={() => {
          setName("UST 4.25% 2034");
        }}
      >
        Load
      </Button>
    </Page>
  );
}

describe("AppShell's page breadcrumb", () => {
  test("shows the page's breadcrumb without rendering the shell round the page again", async () => {
    const rootRoute = createRootRoute({ component: () => <AppShell appName="Workbench" /> });
    const router = createRouter({
      history: createMemoryHistory({ initialEntries: ["/"] }),
      routeTree: rootRoute.addChildren([
        createRoute({
          component: BondPage,
          getParentRoute: () => rootRoute,
          path: "/",
          staticData: { title: "Bond" },
        }),
      ]),
    });
    render(<BasisApp router={router} signIn={fakeSignIn()} />);
    const load = await screen.findByRole("button", { name: "Load" });
    const rendered = counted.shells;
    act(() => {
      load.click();
    });
    expect(await screen.findByText("UST 4.25% 2034")).toBeDefined();
    expect(counted.shells).toBe(rendered);
  });
});
