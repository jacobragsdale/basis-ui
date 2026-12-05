/* SavedViews' changes to the view shown: renaming it, opening it by default, and a store that refuses a change, which
 * BasisApp tells the user of while the menu stays as the store last gave it. */

import "#styles.css";

import { BasisApp, fakeSignIn } from "@basis/ui";
import type { SavedViewStore } from "@basis/ui";
import { createMemoryHistory, createRootRoute, createRouter } from "@tanstack/react-router";
import type { ReactElement } from "react";
import { beforeEach, describe, expect, test } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { SortPage, SortParts } from "./saved-views-sort-page.tsx";
import { seeded, storeWith } from "./saved-views-test-helpers.ts";
import type { Sort } from "./saved-views-test-helpers.ts";

/** The sort page in an app, whose failed changes BasisApp tells the user of in a toast. */
function sortApp(store: SavedViewStore<Sort>): ReactElement {
  const router = createRouter({
    history: createMemoryHistory({ initialEntries: ["/"] }),
    routeTree: createRootRoute({ component: () => <SortParts store={store} /> }),
  });
  return <BasisApp router={router} signIn={fakeSignIn()} />;
}

/** `store`, but its `put` and `remove` refuse, as an API that is down does. */
function refusing(store: SavedViewStore<Sort>): SavedViewStore<Sort> {
  return {
    ...store,
    put: async () => Promise.reject(new Error("The views service is down.")),
    remove: async () => Promise.reject(new Error("The views service is down.")),
  };
}

const shown = page.getByRole("button", { name: "By fund", exact: true });

/** Opens the menu, and expects it to list the two views as the store holds them, By fund the default. */
async function expectViewsAsStored(): Promise<void> {
  await shown.click();
  await expect.element(page.getByRole("menuitemradio", { name: "By book" })).toBeVisible();
  await expect.element(page.getByRole("menuitemradio", { name: "By fund Default" })).toBeVisible();
}

/** Shows the view By book, from the menu, and closes the menu, which a radio item leaves open. */
async function showBook(): Promise<void> {
  await shown.click();
  await page.getByRole("menuitemradio", { name: "By book" }).click();
  await expect.element(page.getByText("Sorted by book")).toBeVisible();
  await userEvent.keyboard("{Escape}");
}

/** The id of the store's default view, or `null` for none. */
async function defaultOf(store: SavedViewStore<Sort>): Promise<string | null> {
  const { defaultId } = await store.list();
  return defaultId;
}

/** The store's views, each as its name and state. */
async function namesAndStates(store: SavedViewStore<Sort>): Promise<unknown[]> {
  const { views } = await store.list();
  return views.map((view) => [view.name, view.state]);
}

describe("SavedViews' changes", () => {
  test("renames the view shown, keeping what it shows", async () => {
    const store = storeWith(seeded);
    await render(<SortPage store={store} />);
    await shown.click();
    await page.getByRole("menuitem", { name: "Rename By fund…" }).click();
    const name = page.getByRole("dialog", { name: "Rename By fund" }).getByLabelText("Name");
    await expect.element(name).toHaveValue("By fund");
    await name.fill("Funds first");
    await page.getByRole("button", { name: "Rename" }).click();
    await expect.element(page.getByRole("button", { name: "Funds first" })).toBeVisible();
    expect(await namesAndStates(store)).toStrictEqual([
      ["By book", { by: "book" }],
      ["Funds first", { by: "fund" }],
    ]);
  });

  test("opens the view shown by default, and marks it so in the menu", async () => {
    const store = storeWith(seeded);
    await render(<SortPage store={store} />);
    await showBook();
    await page.getByRole("button", { name: "By book" }).click();
    await page.getByRole("menuitem", { name: "Open By book by default" }).click();
    await expect.poll(async () => defaultOf(store)).toBe("book");
    await page.getByRole("button", { name: "By book" }).click();
    await expect
      .element(page.getByRole("menuitemradio", { name: "By book Default" }))
      .toBeVisible();
  });
});

describe("SavedViews over a store that refuses a change", () => {
  // A store of its own for each test, seeded with the two views, refusing every change.
  let seededStore = storeWith(seeded);
  beforeEach(() => {
    seededStore = storeWith(seeded);
  });

  test("a rename is told to the user, and the menu keeps the old name", async () => {
    await render(sortApp(refusing(seededStore)));
    await shown.click();
    await page.getByRole("menuitem", { name: "Rename By fund…" }).click();
    await page.getByLabelText("Name").fill("Funds first");
    await page.getByRole("button", { name: "Rename" }).click();
    // The toast, which a screen reader's live region repeats.
    await expect.element(page.getByText("The views service is down.").first()).toBeVisible();
    await expectViewsAsStored();
    await expect
      .element(page.getByRole("menuitemradio", { name: /Funds first/u }))
      .not.toBeInTheDocument();
  });

  test("a delete is told to the user, and the view stays shown and listed", async () => {
    await render(sortApp(refusing(seededStore)));
    await expect.element(page.getByText("Sorted by fund")).toBeVisible();
    await shown.click();
    await page.getByRole("menuitem", { name: "Delete By fund…" }).click();
    await page.getByRole("button", { name: "Delete view" }).click();
    // The toast, which a screen reader's live region repeats.
    await expect.element(page.getByText("The views service is down.").first()).toBeVisible();
    await expectViewsAsStored();
    await expect.element(page.getByText("Sorted by fund")).toBeVisible();
  });
});
