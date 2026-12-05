/* The form that sends its version: it sends the version it opened on; a 409 shows the API's words and "Load the latest
 * version", which opens the form on the trade as it is now, so the next save sends that version; and a save that
 * succeeds opens it on the version saved. */

import "#styles.css";

import { beforeEach, describe, expect, test } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { WithQueryClient } from "#pages/data/with-query-client.tsx";

import { desk } from "./amend-trade-api.ts";
import { AmendTradeExample } from "./amend-trade.tsx";

beforeEach(() => {
  desk.reset();
});

const price = page.getByRole("textbox", { name: "Price" });
const save = page.getByRole("button", { name: "Amend the trade" });
const changed = page.getByRole("alert", { name: "The trade has changed" });

const time = page.getByRole("textbox", { name: "Settlement time" });

/** Another trader amends the trade, then this form saves a price on the version it opened on, which the API refuses. */
async function saveAfterAnotherTrader(): Promise<void> {
  await userEvent.click(page.getByRole("button", { name: "Another trader amends it" }));
  await userEvent.fill(price, "99-20");
  await userEvent.click(save);
  await expect.element(changed).toBeVisible();
}

/** Opens the form, once the trade has loaded into it. */
async function open(): Promise<void> {
  await render(
    <WithQueryClient>
      <AmendTradeExample />
    </WithQueryClient>,
  );
  await expect.element(price).toHaveValue("99-16");
}

describe("a form that sends its version", () => {
  test("sends the version it opened on, and the next save the version saved", async () => {
    await open();
    await userEvent.fill(price, "99-17");
    await userEvent.click(save);
    await expect.poll(() => desk.trade.version).toBe(4);
    await userEvent.fill(price, "99-18");
    await userEvent.click(save);
    await expect.poll(() => desk.trade.version).toBe(5);
    expect(desk.sent.map(({ version }) => version)).toStrictEqual([3, 4]);
    await expect.element(changed).not.toBeInTheDocument();
  });

  test("a 409 shows the API's words, and offers the latest version in place of trying again", async () => {
    await open();
    await saveAfterAnotherTrader();
    await expect
      .element(changed.getByText("Version 3 is not the trade's latest: it is at version 4."))
      .toBeVisible();
    await expect
      .element(changed.getByRole("button", { name: "Try again" }))
      .not.toBeInTheDocument();
    await expect
      .element(changed.getByRole("button", { name: "Load the latest version" }))
      .toBeVisible();
  });

  test("the latest version, once loaded, fills the form, and the next save sends it", async () => {
    await open();
    await saveAfterAnotherTrader();
    await userEvent.click(changed.getByRole("button", { name: "Load the latest version" }));
    await expect.element(changed).not.toBeInTheDocument();
    await expect.element(price).toHaveValue("99-17");
    await expect.element(time).toHaveValue("14:00");
    await userEvent.fill(price, "99-20");
    await userEvent.click(save);
    await expect.poll(() => desk.trade.version).toBe(5);
    expect([desk.sent.map(({ version }) => version), desk.trade.price]).toStrictEqual([
      [3, 4],
      99.625,
    ]);
  });
});
