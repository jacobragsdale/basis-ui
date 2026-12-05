/* FilterBar's range of days and range of numbers load after the bar's first paint, from one module of their own, in
 * the space held for them. A file of its own, so its first render is the first of that module in this page. */

import "#styles.css";

import { RouterProvider } from "@tanstack/react-router";
import { beforeEach, expect, test } from "vite-plus/test";
import { page } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { tradesRouter } from "./filter-bar-trades.ts";
import { TradesPage } from "./filter-bar.tsx";

beforeEach(async () => {
  await page.viewport(1280, 800);
});

/** A box's place and size, rounded to the pixel. */
function boxOf(element: Element): string {
  const { x, y, width, height } = element.getBoundingClientRect();
  return [x, y, width, height].map((side) => Math.round(side)).join(" ");
}

/** The filters' fields in the bar, in order. */
function fields(): Element[] {
  return [...document.querySelectorAll('[data-slot="filter-bar"] [data-slot="filter"]')];
}

/** Each field that holds a control's place while it loads, by its place in the bar, with its box as it first drew,
 * from now until the observer it gives is disconnected. */
function watchHeld(): { readonly held: Map<number, string>; readonly watch: MutationObserver } {
  const held = new Map<number, string>();
  const watch = new MutationObserver(() => {
    for (const [index, field] of fields().entries()) {
      if (field.getAttribute("aria-busy") === "true" && !held.has(index)) {
        held.set(index, boxOf(field));
      }
    }
  });
  watch.observe(document.body, { childList: true, subtree: true });
  return { held, watch };
}

test("the range of days and the range of numbers come after the first paint, where their space was held", async () => {
  const { held, watch } = watchHeld();
  await render(<RouterProvider router={tradesRouter(TradesPage)} />);
  const bar = page.getByRole("search", { name: "Trade filters" });
  await expect.element(bar.getByRole("group", { name: "Par" })).toBeVisible();
  await expect.element(bar.getByRole("button", { name: /Settles/u })).toBeVisible();
  watch.disconnect();
  // Settles and Par, the bar's fourth and fifth filters, each held its place while it loaded.
  expect([...held.keys()]).toStrictEqual([3, 4]);
  expect(fields().filter((field) => field.hasAttribute("aria-busy"))).toStrictEqual([]);
  const loaded = fields();
  expect([...held].map(([index]) => boxOf(loaded[index] ?? document.body))).toStrictEqual([
    ...held.values(),
  ]);
});
