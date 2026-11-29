import "#styles.css";

import {
  AppShell,
  BasisApp,
  HeartIcon,
  Page,
  SearchIcon,
  SparklesIcon,
  fakeSignIn,
} from "@basis/ui";
import type { PhoneTab } from "@basis/ui";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, test } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

const tabs: readonly PhoneTab[] = [
  { icon: SparklesIcon, label: "Discover", to: "/" },
  { holds: ["/artists"], icon: SearchIcon, label: "Browse", to: "/browse" },
  { icon: HeartIcon, label: "Kept", to: "/kept" },
];

function Shell(): ReactElement {
  return <AppShell appName="Pictures" badges={{ "/kept": 3 }} phoneTabs={tabs} />;
}

function titled(title: string): () => ReactElement {
  return function Titled(): ReactElement {
    return <Page title={title}>{title}</Page>;
  };
}

const rootRoute = createRootRoute({ component: Shell });
const routeTree = rootRoute.addChildren([
  createRoute({
    component: titled("Discover"),
    getParentRoute: () => rootRoute,
    path: "/",
    staticData: { icon: SparklesIcon, title: "Discover" },
  }),
  createRoute({
    component: titled("Browse"),
    getParentRoute: () => rootRoute,
    path: "/browse",
    staticData: { title: "Browse" },
  }),
  createRoute({
    component: titled("Artists"),
    getParentRoute: () => rootRoute,
    path: "/artists",
    staticData: { title: "Artists" },
  }),
  createRoute({
    component: titled("An artist"),
    getParentRoute: () => rootRoute,
    path: "/artists/$id",
    staticData: { title: "Artist" },
  }),
  createRoute({
    component: titled("Kept"),
    getParentRoute: () => rootRoute,
    path: "/kept",
    staticData: { icon: HeartIcon, title: "Kept" },
  }),
]);

function PhoneApp({ path }: { readonly path: string }): ReactElement {
  const router = createRouter({
    history: createMemoryHistory({ initialEntries: [path] }),
    routeTree,
  });
  return <BasisApp router={router} signIn={fakeSignIn()} />;
}

describe("a shell with phone tabs", () => {
  beforeEach(async () => {
    await page.viewport(390, 844);
  });

  test("on a phone the tabs take the sidebar's place, the current one lit and a tab's badge on it", async () => {
    await render(<PhoneApp path="/" />);
    const tabBar = page.getByRole("navigation", { name: "Main" });
    await expect
      .element(tabBar.getByRole("link", { name: "Discover" }))
      .toHaveAttribute("aria-current", "page");
    await expect
      .element(tabBar.getByRole("link", { name: "Browse" }))
      .not.toHaveAttribute("aria-current");
    await expect.element(tabBar.getByRole("link", { name: /^Kept\W*3$/u })).toBeVisible();
    await expect
      .element(page.getByRole("button", { name: "Toggle Sidebar" }))
      .not.toBeInTheDocument();
  });

  test("a tab's own page has no back bar, and the document scrolls rather than the shell's column", async () => {
    await render(<PhoneApp path="/" />);
    await expect.element(page.getByRole("heading", { name: "Discover" })).toBeVisible();
    expect(document.querySelector('[data-slot="phone-back-bar"]')).toBeNull();
    const shell = document.querySelector<HTMLElement>('[data-slot="app-shell"]');
    expect(shell?.dataset["phone"]).toBe("tabs");
    expect(getComputedStyle(document.querySelector("main") ?? document.body).overflowY).toBe(
      "visible",
    );
  });

  test("a page a tab holds lights that tab, and with no page to go back to, back goes up a step", async () => {
    await render(<PhoneApp path="/artists/monet" />);
    const tabBar = page.getByRole("navigation", { name: "Main" });
    await expect
      .element(tabBar.getByRole("link", { name: "Browse" }))
      .toHaveAttribute("aria-current", "page");
    await page.getByRole("button", { name: "Artists" }).click();
    await expect.element(page.getByRole("heading", { name: "Artists" })).toBeVisible();
  });

  test("back returns through the history, named after the page it returns to", async () => {
    await render(<PhoneApp path="/artists/monet" />);
    await page.getByRole("button", { name: "Artists" }).click();
    await expect.element(page.getByRole("heading", { name: "Artists" })).toBeVisible();
    await page.getByRole("button", { name: "Artist" }).click();
    await expect.element(page.getByRole("heading", { name: "An artist" })).toBeVisible();
  });

  test("on a wide screen the shell is the desktop's, with no tabs", async () => {
    await page.viewport(1280, 800);
    await render(<PhoneApp path="/" />);
    await expect.element(page.getByRole("complementary", { name: "Pictures" })).toBeVisible();
    await expect.element(page.getByRole("navigation", { name: "Main" })).not.toBeInTheDocument();
  });
});
