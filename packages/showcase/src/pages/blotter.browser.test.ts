import "#styles.css";

import { fixtureBody, mockApi, renderApp, screen, userEvent, waitFor } from "@basis/ui/testing";
import { afterEach, expect, test } from "vite-plus/test";

import { getTradesMockHandler } from "#api/mocks.ts";
import { routeTree } from "#routes.ts";

const api = await mockApi(getTradesMockHandler(await fixtureBody("trades.json")));

afterEach(() => {
  api.reset();
  localStorage.removeItem("basis-ui-views:showcase.blotter");
});

test("the blotter keeps search while editing and saves totals without saving a temporary search", async () => {
  renderApp(routeTree, "/blotter");
  const user = userEvent.setup();
  const search = await screen.findByRole("searchbox", { name: "Search the grid" });
  const totals = screen.getByRole("button", { name: "Totals" });
  await user.type(search, "Atlas{Enter}");
  await user.click(totals);
  await waitFor(() => {
    expect(totals.getAttribute("aria-pressed")).toBe("false");
    expect(search).toHaveProperty("value", "Atlas");
  });
  await user.click(screen.getByRole("button", { name: "Blotter views" }));
  await user.click(await screen.findByRole("menuitem", { name: /Save as a new view/u }));
  await user.type(await screen.findByLabelText("Name"), "Desk");
  await user.click(screen.getByRole("button", { name: "Save view" }));
  await screen.findByRole("button", { name: "Desk" });
  await user.click(totals);
  await user.click(await screen.findByRole("button", { name: "Desk (changed)" }));
  await user.click(await screen.findByRole("menuitemradio", { name: "Desk" }));
  await waitFor(() => {
    expect(totals.getAttribute("aria-pressed")).toBe("false");
    expect(search).toHaveProperty("value", "");
  });
});
