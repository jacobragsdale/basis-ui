import "#styles.css";

import { fixtureBody, mockApi, renderApp, screen, userEvent, waitFor } from "@basis/ui/testing";
import { afterEach, expect, test } from "vite-plus/test";

import { getTradesMockHandler } from "#api/mocks.ts";
import { routeTree } from "#routes.ts";

const api = await mockApi(getTradesMockHandler(await fixtureBody("trades.json")));

afterEach(() => {
  api.reset();
});

test("the blotter keeps search while toggling totals", async () => {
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
});
