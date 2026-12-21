/* The components page: the parts that work together over a list, its search box, toggle group, sortable heading and
 * chosen row. The routes' test opens the page and runs axe over it. */

import { mockApi, renderApp, screen, userEvent } from "@basis/ui/testing";
import { expect, test } from "vite-plus/test";

import { routeTree } from "#routes.ts";

await mockApi();

/** The orders shown, top to bottom, by their security. */
function securities(): readonly (string | null | undefined)[] {
  return [...document.querySelectorAll("#orders tbody tr")].map(
    (row) => row.querySelector("td")?.textContent,
  );
}

test("searches, narrows and sorts the orders", async () => {
  const user = userEvent.setup();
  renderApp(routeTree, "/components");
  await screen.findByRole("searchbox", { name: "Search orders" });
  expect(securities()).toEqual(["UST 4.625 2056", "UST 4.25 2036", "UST 3.875 2029"]);
  await user.click(screen.getByRole("button", { name: "Par" }));
  expect(securities()).toEqual(["UST 3.875 2029", "UST 4.25 2036", "UST 4.625 2056"]);
  await user.click(screen.getByRole("button", { name: "Buy" }));
  expect(securities()).toEqual(["UST 4.25 2036", "UST 4.625 2056"]);
  await user.keyboard("/2036");
  expect(securities()).toEqual(["UST 4.25 2036"]);
});

test("shows Markdown and code in their tab", async () => {
  const user = userEvent.setup();
  renderApp(routeTree, "/components");
  await user.click(await screen.findByRole("tab", { name: "Markdown" }));
  expect(await screen.findByText("Fixed Income Summary")).toBeTruthy();
});
