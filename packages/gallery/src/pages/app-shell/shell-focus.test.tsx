import "#styles.css";

import {
  AppShell,
  BasisApp,
  Button,
  ChartLineIcon,
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
  Page,
  TableIcon,
  fakeSignIn,
} from "@basis/ui";
import { useSuspenseQuery } from "@tanstack/react-query";
import {
  Link,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  useSearch,
} from "@tanstack/react-router";
import type { RouterHistory } from "@tanstack/react-router";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

/** Resolves after `ms` milliseconds. */
async function after(ms: number): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<undefined>();
  setTimeout(resolve, ms);
  await promise;
}

/** The desk the address's search parameters name, or none. */
function deskOf(search: unknown): string {
  const desk: unknown =
    typeof search === "object" && search !== null ? Reflect.get(search, "desk") : undefined;
  return typeof desk === "string" ? desk : "every desk";
}

/** The page of trades, which shows the desk its address's search parameters name, as a filtered page does. */
function TradesPage(): ReactElement {
  const search: unknown = useSearch({ strict: false });
  return (
    <Page title="Trades">
      <p>Showing {deskOf(search)}.</p>
      <Button variant="outline">Export</Button>
    </Page>
  );
}

function CurvesPage(): ReactElement {
  return <Page title="Curves">The curves.</Page>;
}

/** A page that waits for its data before it renders anything, as one with a suspending query does. */
function HeldPage(): ReactElement {
  const { data } = useSuspenseQuery({
    queryFn: async () => {
      await after(150);
      return "The data, at last.";
    },
    queryKey: ["held"],
  });
  return <Page title="Held">{data}</Page>;
}

/** A page whose component loads lazily, a moment after it is asked for. */
function SlowPage(): ReactElement {
  return <Page title="Slow">Loaded.</Page>;
}

/** A dialog in the shell's header, which stays open across a change of page, with a link to the curves inside. */
function DeskDialog(): ReactElement {
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" />}>Desk</DialogTrigger>
      <DialogContent>
        <DialogTitle>The desk</DialogTitle>
        <Link to="/curves">Go to the curves</Link>
      </DialogContent>
    </Dialog>
  );
}

function Shell(): ReactElement {
  return <AppShell appName="Rates" header={<DeskDialog />} />;
}

const rootRoute = createRootRoute({ component: Shell });

const routeTree = rootRoute.addChildren([
  createRoute({
    component: TradesPage,
    getParentRoute: () => rootRoute,
    path: "/",
    staticData: { icon: TableIcon, title: "Trades" },
  }),
  createRoute({
    component: CurvesPage,
    getParentRoute: () => rootRoute,
    path: "/curves",
    staticData: { icon: ChartLineIcon, title: "Curves" },
  }),
  createRoute({
    component: HeldPage,
    getParentRoute: () => rootRoute,
    path: "/held",
    staticData: { title: "Held" },
  }),
  createRoute({
    component: lazyRouteComponent(async () => {
      await after(100);
      return { default: SlowPage };
    }),
    getParentRoute: () => rootRoute,
    path: "/slow",
    staticData: { title: "Slow" },
  }),
]);

/** The page's heading named `name`. */
function heading(name: string): ReturnType<typeof page.getByRole> {
  return page.getByRole("heading", { level: 1, name });
}

/** The app on the shell, on `history`, opened on the trades, once the page is up. */
async function openApp(
  history: RouterHistory = createMemoryHistory({ initialEntries: ["/"] }),
): Promise<void> {
  const router = createRouter({ history, routeTree });
  await render(<BasisApp router={router} signIn={fakeSignIn()} />);
  await expect.element(heading("Trades")).toBeVisible();
}

/** The shell's live region, where a change of page speaks the new page's title. */
const spoken = page.getByRole("status");

const sidebar = page.getByRole("complementary", { name: "Rates" });

beforeEach(async () => {
  await page.viewport(1280, 800);
  await cookieStore.delete("basis-ui-sidebar");
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the skip link", () => {
  test("is the first stop for Tab, shown while it has the focus, and moves the focus to the main region", async () => {
    await openApp();
    // The first page shown leaves the focus where the browser put it, and speaks nothing.
    expect([document.activeElement, spoken.element().textContent]).toStrictEqual([
      document.body,
      "",
    ]);
    await userEvent.tab();
    const skip = page.getByRole("link", { name: "Skip to content" });
    await expect.element(skip).toHaveFocus();
    expect(skip.element().getBoundingClientRect().width).toBeGreaterThan(24);
    await userEvent.keyboard("{Enter}");
    await expect.element(page.getByRole("main")).toHaveFocus();
    await userEvent.tab();
    expect(page.getByRole("main").element().contains(document.activeElement)).toBe(true);
  });

  test("off the canvas, the sidebar is passed over: Tab goes from the skip link to the trigger", async () => {
    await openApp();
    const trigger = page.getByRole("banner").getByRole("button", { name: "Toggle Sidebar" });
    await userEvent.click(trigger);
    page.getByRole("link", { name: "Skip to content" }).element().focus();
    await userEvent.tab();
    await expect.element(trigger).toHaveFocus();
  });
});

describe("a change of page", () => {
  test("by a sidebar link, moves the focus to the new page's heading and speaks its title", async () => {
    await openApp();
    await sidebar.getByRole("link", { name: "Curves" }).click();
    await expect.element(heading("Curves")).toHaveFocus();
    await expect.element(spoken).toHaveTextContent("Curves");
  });

  test("by the command palette, moves the focus to the new page's heading and speaks its title", async () => {
    await openApp();
    await userEvent.keyboard("{Control>}k{/Control}");
    const palette = page.getByRole("dialog", { name: "Go to or run" });
    await expect.element(palette).toBeVisible();
    await userEvent.keyboard("Curves");
    await expect.element(palette.getByRole("option", { name: "Curves" })).toBeVisible();
    await userEvent.keyboard("{Enter}");
    await expect.element(palette).not.toBeInTheDocument();
    await expect.element(heading("Curves")).toHaveFocus();
    await expect.element(spoken).toHaveTextContent("Curves");
  });

  test("to a page whose component loads lazily, moves the focus to its heading once it is shown", async () => {
    await openApp();
    await sidebar.getByRole("link", { name: "Slow" }).click();
    await expect.element(heading("Slow")).toHaveFocus();
    await expect.element(spoken).toHaveTextContent("Slow");
  });

  test("to a page that waits for its data, moves the focus to its heading when it arrives", async () => {
    await openApp();
    await sidebar.getByRole("link", { name: "Held" }).click();
    await expect.element(heading("Held")).toHaveFocus();
    await expect.element(spoken).toHaveTextContent("Held");
  });

  test("to a page that waits for its data, stops its 10 s wait for the heading once the heading arrives", async () => {
    const started = vi.spyOn(globalThis, "setTimeout");
    const cleared = vi.spyOn(globalThis, "clearTimeout");
    await openApp();
    await sidebar.getByRole("link", { name: "Held" }).click();
    await expect.element(heading("Held")).toHaveFocus();
    const waits = started.mock.calls.flatMap(([, delay], index): unknown[] => {
      const timer: unknown = started.mock.results[index]?.value;
      return delay === 10_000 ? [timer] : [];
    });
    expect(waits).toHaveLength(1);
    expect(cleared.mock.calls.map(([id]) => id)).toContain(waits[0]);
  });

  test("of its search parameters alone, as a filter writes them, moves nothing and speaks nothing", async () => {
    const history = createMemoryHistory({ initialEntries: ["/"] });
    await openApp(history);
    const exportButton = page.getByRole("button", { name: "Export" });
    exportButton.element().focus();
    history.push("/?desk=rates");
    await expect.element(page.getByText("Showing rates.")).toBeVisible();
    await after(50);
    expect([document.activeElement, spoken.element().textContent]).toStrictEqual([
      exportButton.element(),
      "",
    ]);
  });

  test("leaves the focus in a dialog that is open", async () => {
    await openApp();
    await page.getByRole("button", { name: "Desk" }).click();
    const dialog = page.getByRole("dialog", { name: "The desk" });
    await expect.element(dialog).toBeVisible();
    const link = dialog.getByRole("link", { name: "Go to the curves" });
    link.element().focus();
    await userEvent.keyboard("{Enter}");
    await expect.poll(() => document.title).toBe("Curves · Rates");
    await expect.element(link).toHaveFocus();
  });
});
