import "#styles.css";

import { describe, expect, test } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import {
  BlotterPagination,
  BondLinks,
  DeskBreadcrumb,
  FirstPagePagination,
  HeldPagination,
} from "./links.tsx";
import { all, computedColour, inCompactDensity, isTarget } from "./test-helpers.ts";

describe("Breadcrumb", () => {
  test("is a navigation landmark named breadcrumb, with its links named by their text", async () => {
    const screen = await render(<DeskBreadcrumb />);
    const trail = screen.getByRole("navigation", { name: "breadcrumb" });
    await expect
      .element(trail.getByRole("link", { name: "Home" }))
      .toHaveAttribute("href", "#home");
    await expect.element(trail.getByRole("link", { name: "Rates" })).toBeVisible();
    await expect.element(trail.getByRole("list")).toBeVisible();
  });

  test("render makes a link the router's link, which stays a link", async () => {
    const screen = await render(<DeskBreadcrumb />);
    const desks = screen.getByRole("link", { name: "Desks" });
    await expect.element(desks).toHaveAttribute("href", "#desks");
    await expect.element(desks).toHaveAttribute("data-router", "true");
  });

  test("the current page is text marked aria-current, not a link", async () => {
    const screen = await render(<DeskBreadcrumb />);
    const current = screen.getByText("10-year note");
    await expect.element(current).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "10-year note" }).query()).toBeNull();
  });

  test("the separators and the ellipsis are hidden from assistive technology", async () => {
    const screen = await render(<DeskBreadcrumb />);
    const marks = all(
      screen.container,
      '[data-slot="breadcrumb-separator"], [data-slot="breadcrumb-ellipsis"]',
    );
    expect(marks.map((mark) => mark.getAttribute("aria-hidden"))).toStrictEqual(
      marks.map(() => "true"),
    );
  });

  test("its links stay 24 px targets in the compact density", async () => {
    await inCompactDensity(async () => {
      const screen = await render(<DeskBreadcrumb />);
      const links = all(screen.container, "a");
      expect(links.filter((link) => !isTarget(link))).toStrictEqual([]);
    });
  });
});

describe("Pagination", () => {
  test("is a navigation landmark named pagination, with the previous and next links named for where they go", async () => {
    const screen = await render(<BlotterPagination />);
    const pages = screen.getByRole("navigation", { name: "pagination" });
    await expect
      .element(pages.getByRole("link", { name: "Go to previous page" }))
      .toHaveAttribute("href", "#page-1");
    await expect
      .element(pages.getByRole("link", { name: "Go to next page" }))
      .toHaveAttribute("href", "#page-3");
  });

  test("the current page's link is marked aria-current and drawn in the outline look", async () => {
    const screen = await render(<BlotterPagination />);
    const current = screen.getByRole("link", { name: "2", exact: true });
    await expect.element(current).toHaveAttribute("aria-current", "page");
    await expect.element(current).toHaveAttribute("data-variant", "outline");
    await expect
      .element(screen.getByRole("link", { name: "1", exact: true }))
      .toHaveAttribute("data-variant", "ghost");
  });

  test("render makes a page link the router's link, which stays a link", async () => {
    const screen = await render(<BlotterPagination />);
    const third = screen.getByRole("link", { name: "3", exact: true });
    await expect.element(third).toHaveAttribute("href", "#page-3");
    await expect.element(third).toHaveAttribute("data-router", "true");
  });

  test("a disabled link goes nowhere and says it is unavailable, and looks disabled", async () => {
    const screen = await render(<FirstPagePagination />);
    const before = screen.getByRole("link", { name: "Go to previous page" });
    await expect.element(before).toHaveAttribute("aria-disabled", "true");
    await expect.element(before).not.toHaveAttribute("href");
    await expect.element(before).not.toHaveAttribute("data-router");
    expect(getComputedStyle(before.element()).opacity).not.toBe("1");
    await expect
      .element(screen.getByRole("link", { name: "Go to next page" }))
      .toHaveAttribute("href", "#page-2");
  });

  test("a disabled link is not a stop for Tab", async () => {
    await render(<FirstPagePagination />);
    await userEvent.tab();
    expect(document.activeElement?.textContent).toBe("1");
    await userEvent.tab();
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Go to next page");
  });

  test("a page the app holds is stepped by buttons, disabled at the ends", async () => {
    const screen = await render(<HeldPagination />);
    const before = screen.getByRole("button", { name: "Go to previous page" });
    const after = screen.getByRole("button", { name: "Go to next page" });
    await expect.element(after).toHaveAttribute("aria-disabled", "true");
    await after.click({ force: true });
    await expect.element(screen.getByText("Page 3 of 3")).toBeVisible();
    await before.click();
    await expect.element(screen.getByText("Page 2 of 3")).toBeVisible();
    await expect.element(after).not.toHaveAttribute("aria-disabled");
  });

  test("a button keeps the focus when it reaches the end, and does nothing there", async () => {
    const screen = await render(<HeldPagination />);
    const before = screen.getByRole("button", { name: "Go to previous page" });
    await before.click();
    await before.click();
    await expect.element(screen.getByText("Page 1 of 3")).toBeVisible();
    await expect.element(before).toHaveAttribute("aria-disabled", "true");
    expect(document.activeElement).toBe(before.element());
    await userEvent.keyboard("{Enter}");
    await expect.element(screen.getByText("Page 1 of 3")).toBeVisible();
  });

  test("its links stay 24 px targets in the compact density", async () => {
    await inCompactDensity(async () => {
      const screen = await render(<BlotterPagination />);
      const links = all(screen.container, "a");
      expect(links.filter((link) => !isTarget(link))).toStrictEqual([]);
    });
  });
});

describe("TextLink", () => {
  test("is a link named by its text, in a sentence and in a description list's value", async () => {
    const screen = await render(<BondLinks />);
    await expect
      .element(screen.getByRole("link", { name: "10-year note" }))
      .toHaveAttribute("href", "#bonds/US91282CRF04");
    const trade = screen.getByRole("definition").filter({ hasText: "91282CRF0" });
    await expect
      .element(trade.getByRole("link", { name: "91282CRF0" }))
      .toHaveAttribute("href", "#bonds/91282CRF0");
  });

  test("has the theme's look for a link: the primary colour, underlined", async () => {
    const screen = await render(<BondLinks />);
    const links = screen.getByRole("link").all();
    const looks = links.map((link) => {
      const style = getComputedStyle(link.element());
      return [style.color, style.textDecorationLine];
    });
    expect(looks).toStrictEqual(links.map(() => [computedColour("var(--primary)"), "underline"]));
  });

  test("takes the focus from the keyboard, and draws the focus ring", async () => {
    const screen = await render(<BondLinks />);
    await userEvent.tab();
    const link = screen.getByRole("link", { name: "10-year note" });
    await expect.element(link).toHaveFocus();
    const style = getComputedStyle(link.element());
    expect([style.outlineStyle, style.outlineColor]).toStrictEqual([
      "solid",
      computedColour("var(--ring)"),
    ]);
  });

  test("render makes it the router's link, which stays a link in the same look", async () => {
    const screen = await render(<BondLinks />);
    const routed = screen.getByRole("link", { name: "US912810UE63" });
    await expect.element(routed).toHaveAttribute("href", "#bonds/US912810UE63");
    await expect.element(routed).toHaveAttribute("data-router", "true");
    await expect.element(routed).toHaveAttribute("data-slot", "text-link");
  });
});
