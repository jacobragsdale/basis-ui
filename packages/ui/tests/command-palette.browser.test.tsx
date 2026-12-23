/* The command palette: every page, command and server match can be found, an app can open it itself, and a page's
 * command wins the keys it shares with an app's. */

import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import "#styles/styles.css";
import {
  AppShell,
  BasisApp,
  Button,
  CommandPalette,
  Page,
  ShortcutProvider,
  fakeSignIn,
  usePageCommands,
} from "#index.ts";
import type { PaletteCommand } from "#index.ts";

afterEach(cleanup);

function command(id: string, label: string, run: () => void = () => undefined): PaletteCommand {
  return { id, label, run };
}

/** 120 commands, numbered from 1. */
const manyCommands = Array.from({ length: 120 }, (_, index) =>
  command(`report-${index + 1}`, `Report ${index + 1}`),
);

/** Renders the palette in an app of `pages` pages, numbered from 1, and waits for the app to show. */
async function renderPalette(palette: ReactElement, pages = 0): Promise<void> {
  const rootRoute = createRootRoute({
    component: () => (
      <ShortcutProvider>
        <p>Workbench</p>
        {palette}
      </ShortcutProvider>
    ),
  });
  const router = createRouter({
    history: createMemoryHistory({ initialEntries: ["/"] }),
    routeTree: rootRoute.addChildren(
      Array.from({ length: pages }, (_, index) =>
        createRoute({
          getParentRoute: () => rootRoute,
          path: `/page-${index + 1}`,
          staticData: { title: `Page ${index + 1}` },
        }),
      ),
    ),
  });
  render(<RouterProvider router={router} />);
  await screen.findByText("Workbench");
}

/** Opens the palette with Ctrl+K. */
async function openPalette(): Promise<void> {
  await userEvent.keyboard("{Control>}k{/Control}");
  await screen.findByRole("dialog", {}, { timeout: 5000 });
}

function options(): (string | null)[] {
  return screen.queryAllByRole("option").map((option) => option.textContent);
}

describe("the command palette's search", () => {
  test("finds a command and a page past the first 100, and draws at most 100 of each", async () => {
    await renderPalette(<CommandPalette commands={manyCommands} />, 120);
    await openPalette();
    expect(options()).toHaveLength(200);
    await userEvent.keyboard("Report 117");
    await waitFor(() => {
      expect(options()).toStrictEqual(["Report 117"]);
    });
    await userEvent.clear(screen.getByRole("combobox"));
    await userEvent.keyboard("Page 118");
    await waitFor(() => {
      expect(options()).toStrictEqual(["Page 118"]);
    });
  });

  test("shows every match searchEntities answers, and drops one the next text rules out", async () => {
    const searchEntities = vi.fn<
      (query: string, signal: AbortSignal) => Promise<readonly PaletteCommand[]>
    >(async (query) =>
      query === "apple"
        ? [command("037833100", "AAPL 4.65% 2046")]
        : Promise.reject(new Error("The search is down.")),
    );
    await renderPalette(<CommandPalette searchEntities={searchEntities} />);
    await openPalette();
    await userEvent.keyboard("apple");
    await waitFor(() => {
      expect(options()).toStrictEqual(["AAPL 4.65% 2046"]);
    });
    expect(screen.queryByText("Nothing matches.")).toBeNull();
    await userEvent.keyboard("s");
    await waitFor(() => {
      expect(searchEntities).toHaveBeenLastCalledWith("apples", expect.anything());
    });
    expect(options()).toStrictEqual([]);
    expect(screen.getByText("Nothing matches.")).toBeTruthy();
  });
});

describe("the command palette's open", () => {
  test("follows the app's, which hears of each change", async () => {
    const heard = vi.fn<(open: boolean) => void>();
    const run = vi.fn<() => void>();
    function Search(): ReactElement {
      const [open, setOpen] = useState(false);
      return (
        <>
          <Button
            onClick={() => {
              setOpen(true);
            }}
          >
            Search
          </Button>
          <CommandPalette
            commands={[command("refresh", "Refresh prices", run)]}
            open={open}
            onOpenChange={(next) => {
              heard(next);
              setOpen(next);
            }}
          />
        </>
      );
    }
    await renderPalette(<Search />);
    await userEvent.click(await screen.findByRole("button", { name: "Search" }));
    await screen.findByRole("dialog");
    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    await openPalette();
    await userEvent.keyboard("refresh{Enter}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    expect(run).toHaveBeenCalledOnce();
    expect(heard.mock.calls).toStrictEqual([[false], [true], [false]]);
  });
});

describe("a page's command", () => {
  test("wins the keys it shares with an app's, with no conflict logged", async () => {
    const logged = vi.spyOn(console, "error");
    const appRun = vi.fn<() => void>();
    const pageRun = vi.fn<() => void>();
    const appCommands = [{ ...command("app", "Refresh prices", appRun), shortcut: "alt+r" }];
    const pageCommands = [{ ...command("page", "Refresh trades", pageRun), shortcut: "alt+r" }];
    function Trades(): ReactElement {
      usePageCommands(pageCommands);
      return <Page title="Trades">Blotter</Page>;
    }
    const rootRoute = createRootRoute({
      component: () => <AppShell appName="Workbench" commands={appCommands} />,
    });
    const router = createRouter({
      history: createMemoryHistory({ initialEntries: ["/"] }),
      routeTree: rootRoute.addChildren([
        createRoute({
          component: Trades,
          getParentRoute: () => rootRoute,
          path: "/",
          staticData: { title: "Trades" },
        }),
      ]),
    });
    render(<BasisApp router={router} signIn={fakeSignIn()} />);
    await screen.findByText("Blotter");
    await userEvent.keyboard("{Alt>}r{/Alt}");
    expect(pageRun).toHaveBeenCalledOnce();
    expect(appRun).not.toHaveBeenCalled();
    expect(logged).not.toHaveBeenCalled();
    logged.mockRestore();
  });
});
