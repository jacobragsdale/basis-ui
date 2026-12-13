import "#styles.css";

import { preferencesCookie } from "@basis/ui";
import { afterEach, describe, expect, test } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { AppShellSection, EnvironmentBannerSection } from "./shell-parts.tsx";

/** The preferences cookie's value, as the browser holds it. */
async function storedValue(): Promise<string | undefined> {
  const cookie = await cookieStore.get(preferencesCookie);
  return cookie?.value;
}

/** Puts the page's root back as the tests found it: light, comfortable, and no stored choice. */
afterEach(async () => {
  const root = document.documentElement;
  root.classList.remove("dark");
  root.style.colorScheme = "";
  root.dataset["density"] = "comfortable";
  delete root.dataset["theme"];
  await cookieStore.delete(preferencesCookie);
});

describe("the app shell's parts", () => {
  test("AppShell runs in its frame: the sidebar's pages, the breadcrumbs and the QA badge", async () => {
    const screen = await render(<AppShellSection />);
    const app = screen.getByRole("region", { name: "An app on the shell" });
    await expect.element(app.getByRole("heading", { level: 1, name: "Positions" })).toBeVisible();
    await expect.element(app.getByRole("link", { name: "Trades" })).toBeVisible();
    await expect.element(app.getByRole("link", { name: "Book a trade" })).toBeVisible();
    await expect.element(app.getByText("QA", { exact: true })).toBeVisible();
  });

  test("a sidebar link moves the framed app to its page, and the breadcrumbs follow", async () => {
    const screen = await render(<AppShellSection />);
    const app = screen.getByRole("region", { name: "An app on the shell" });
    await app.getByRole("link", { name: "Trades" }).click();
    await expect.element(app.getByRole("heading", { level: 1, name: "Trades" })).toBeVisible();
  });

  test("the banner sits above the sidebar, and the shell fills its frame without scrolling", async () => {
    await page.viewport(1280, 800);
    const screen = await render(<AppShellSection />);
    const app = screen.getByRole("region", { name: "An app on the shell" });
    // The framed app's router is the page's, so it may be on any of its pages.
    await expect.element(app.getByRole("heading", { level: 1 })).toBeVisible();
    const frame = app.element();
    const [banner, sidebar] = ["environment-banner", "sidebar-container"].map((slot) =>
      frame.querySelector(`[data-slot="${slot}"]`)?.getBoundingClientRect(),
    );
    const inside = frame.getBoundingClientRect().top + frame.clientTop + frame.clientHeight;
    expect([
      (sidebar?.top ?? 0) >= (banner?.bottom ?? Infinity),
      (sidebar?.bottom ?? Infinity) <= inside,
      frame.scrollHeight === frame.clientHeight,
    ]).toStrictEqual([true, true, true]);
  });

  test("the framed app shows the mode and density it is told, over the stored choice", async () => {
    await cookieStore.set(preferencesCookie, "light.comfortable");
    const screen = await render(
      <AppShellSection
        preferences={{ density: "compact", mode: "dark", motion: "full", theme: "ink" }}
      />,
    );
    const app = screen.getByRole("region", { name: "An app on the shell" });
    await expect.element(app.getByRole("heading", { level: 1 })).toBeVisible();
    const root = document.documentElement;
    expect([root.classList.contains("dark"), root.dataset["density"]]).toStrictEqual([
      true,
      "compact",
    ]);
  });

  test("the user menu reads the stored choice as it opens, so a change there keeps another app's", async () => {
    const screen = await render(<AppShellSection />);
    const app = screen.getByRole("region", { name: "An app on the shell" });
    await expect.element(app.getByRole("heading", { level: 1 })).toBeVisible();
    // Another app on the shared domain changes the mode after this page has rendered its menu.
    await cookieStore.set(preferencesCookie, "dark.comfortable.full.ink");
    await app.getByRole("button", { name: "Dev User" }).click();
    await expect.element(page.getByRole("menuitemradio", { name: "Dark" })).toBeChecked();
    await page.getByRole("menuitemradio", { name: "Compact" }).click();
    await expect.poll(storedValue).toBe("dark.compact.full.ink.host");
    expect(document.documentElement.dataset["theme"]).toBe("ink");
  });

  test("the user menu offers no choice of theme, as Ink alone ships", async () => {
    const screen = await render(<AppShellSection />);
    const app = screen.getByRole("region", { name: "An app on the shell" });
    await app.getByRole("button", { name: "Dev User" }).click();
    await expect.element(page.getByRole("group", { name: "Density" })).toBeVisible();
    expect(page.getByRole("group", { name: "Theme" }).query()).toBeNull();
  });

  test("a stored theme no longer shipped, such as desk, shows Ink and breaks nothing", async () => {
    await cookieStore.set(preferencesCookie, "dark.comfortable.full.desk");
    const screen = await render(<AppShellSection />);
    const app = screen.getByRole("region", { name: "An app on the shell" });
    await expect.element(app.getByRole("heading", { level: 1 })).toBeVisible();
    await app.getByRole("button", { name: "Dev User" }).click();
    await expect.element(page.getByRole("menuitemradio", { name: "Dark" })).toBeChecked();
    await page.getByRole("menuitemradio", { name: "Compact" }).click();
    await expect.poll(storedValue).toBe("dark.compact.full.ink.host");
    expect(document.documentElement.dataset["theme"]).toBe("ink");
  });

  test("for QA, the shell draws a stripe named for assistive technology, and the sidebar's header a badge", async () => {
    const screen = await render(<AppShellSection />);
    const app = screen.getByRole("region", { name: "An app on the shell" });
    const stripe = app.getByRole("status", { name: "QA environment" });
    await expect.element(stripe).toHaveAttribute("data-variant", "stripe");
    await expect.element(stripe).toHaveTextContent("");
    const brand = app.element().querySelector('[data-slot="app-sidebar-brand"]');
    expect(brand?.querySelector('[data-slot="environment-banner"]')?.textContent).toBe("QA");
    expect(brand?.querySelector('[data-slot="app-sidebar-mark"]')?.textContent).not.toBe("");
  });

  test("a stripe is a thin rule in the environment's colour, and a badge its name", async () => {
    const screen = await render(<EnvironmentBannerSection />);
    const stripes = [...screen.container.querySelectorAll<HTMLElement>('[data-variant="stripe"]')];
    expect(
      stripes.map((stripe) => [stripe.textContent, stripe.getBoundingClientRect().height < 6]),
    ).toStrictEqual([
      ["", true],
      ["", true],
    ]);
    expect(stripes[1]?.title).toBe("QA: positions-api, QA cluster");
    const badges = [...screen.container.querySelectorAll<HTMLElement>('[data-variant="badge"]')];
    expect(badges.map((badge) => badge.textContent)).toStrictEqual([
      "Development",
      "QA",
      "Production",
    ]);
  });

  test("the banner names each environment", async () => {
    const screen = await render(<EnvironmentBannerSection />);
    await expect
      .element(screen.getByText("Development: positions-api on this desktop"))
      .toBeVisible();
    await expect.element(screen.getByText("Production").first()).toBeVisible();
  });
});
