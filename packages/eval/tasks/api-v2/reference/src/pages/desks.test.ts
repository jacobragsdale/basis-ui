/* The desks page, on the generated client's handler. Written with @basis/ui/testing, so it runs in Chromium and in a
 * Node DOM. */

import { mockApi, renderApp, screen } from "@basis/ui/testing";
import { afterAll, expect, test } from "vite-plus/test";

import { getListDesksMockHandler } from "#api/mocks.ts";
import { routeTree } from "#routes.ts";

const api = await mockApi(
  getListDesksMockHandler([
    {
      desk: "Rates",
      head_first_name: "Dana",
      head_last_name: "Whitfield",
      limit: 5_000_000_000,
      traders: 6,
    },
  ]),
);

afterAll(async () => {
  await api.close();
});

test("the desks page lists each desk with its limit in dollars", async () => {
  renderApp(routeTree, "/desks");
  expect(await screen.findByRole("cell", { name: "Dana Whitfield" })).toBeTruthy();
  expect(screen.getByRole("cell", { name: "$5,000,000,000" })).toBeTruthy();
});
