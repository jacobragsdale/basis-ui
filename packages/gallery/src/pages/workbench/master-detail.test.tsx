import "#styles.css";

import { RouterProvider } from "@tanstack/react-router";
import { describe, expect, test } from "vite-plus/test";
import { page, userEvent } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { blotterRouter } from "./blotter-router.ts";
import { inCompact, isTarget } from "./test-helpers.ts";

type Router = ReturnType<typeof blotterRouter>;

const list = page.getByRole("region", { name: "Trades" });
const detail = page.getByRole("region", { name: "Trade details" });
const resizeHandle = page.getByRole("separator", { name: "Resize the trade list" });

/** The blotter, opened with `selected`, once its list is up, and its router. */
async function openBlotter(search = ""): Promise<Router> {
  const router = blotterRouter(search);
  await render(
    <div className="h-96">
      <RouterProvider router={router} />
    </div>,
  );
  await expect.element(list).toBeVisible();
  return router;
}

/** The selection the router's address holds. */
function selectedOf(router: Router): unknown {
  return structuredClone(router.state.location.search);
}

/** The list's item for `id`. */
function item(id: string): ReturnType<typeof list.getByRole> {
  return list.getByRole("button", { name: new RegExp(`^${id}`, "u") });
}

describe("MasterDetail", () => {
  test("lays out the list and the detail as named regions, split by a named handle", async () => {
    await openBlotter();
    await expect.element(detail).toBeVisible();
    const handle = page.getByRole("separator", { name: "Resize the trade list" });
    await expect.element(handle).toHaveAttribute("aria-valuenow", "40");
    const controls = handle.element().getAttribute("aria-controls") ?? "";
    expect(document.querySelector(`#${controls}`)?.contains(list.element())).toBe(true);
    const listBox = list.element().getBoundingClientRect();
    expect(listBox.right).toBeLessThanOrEqual(detail.element().getBoundingClientRect().left);
  });

  test("with nothing selected, the detail says to select one", async () => {
    await openBlotter();
    await expect.element(detail.getByText("Select one to see it here.")).toBeVisible();
    expect(
      list
        .getByRole("button")
        .all()
        .map((each) => each.element().ariaCurrent),
    ).toStrictEqual([null, null, null]);
  });

  test("choosing an item writes it to the address, marks it current and shows its record", async () => {
    const router = await openBlotter();
    await item("T-1002").click();
    await expect.poll(() => selectedOf(router)).toStrictEqual({ selected: "T-1002" });
    await expect.element(item("T-1002")).toHaveAttribute("aria-current", "true");
    await expect
      .element(detail.getByRole("heading", { name: "Fannie Mae 1.875% 2030" }))
      .toBeVisible();
  });

  test("a link with a selection opens it, and Back steps to the selection before", async () => {
    const router = await openBlotter("?selected=T-1001");
    await expect.element(item("T-1001")).toHaveAttribute("aria-current", "true");
    await item("T-1003").click();
    await expect.poll(() => selectedOf(router)).toStrictEqual({ selected: "T-1003" });
    router.history.back();
    await expect.poll(() => selectedOf(router)).toStrictEqual({ selected: "T-1001" });
    await expect
      .element(detail.getByRole("heading", { name: "US Treasury 4.125% 2036" }))
      .toBeVisible();
  });

  test("a selection the address holds that is not text opens with nothing selected", async () => {
    await openBlotter("?selected=42");
    await expect.element(detail.getByText("Select one to see it here.")).toBeVisible();
  });

  test("the up and down arrows move the focus between the items, stopping at the ends", async () => {
    await openBlotter();
    item("T-1001").element().focus();
    await userEvent.keyboard("{ArrowDown}");
    await expect.element(item("T-1002")).toHaveFocus();
    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    await expect.element(item("T-1003")).toHaveFocus();
    await userEvent.keyboard("{ArrowUp}");
    await expect.element(item("T-1002")).toHaveFocus();
  });

  test("Home and End move the focus to the first and last items, and only Enter selects", async () => {
    const router = await openBlotter();
    item("T-1002").element().focus();
    await userEvent.keyboard("{End}");
    await expect.element(item("T-1003")).toHaveFocus();
    await userEvent.keyboard("{Home}");
    await expect.element(item("T-1001")).toHaveFocus();
    expect(selectedOf(router)).toStrictEqual({});
    await userEvent.keyboard("{Enter}");
    await expect.poll(() => selectedOf(router)).toStrictEqual({ selected: "T-1001" });
  });

  test("the selected item takes the selection's colour, and each item is at least 24 px tall in compact", async () => {
    await openBlotter("?selected=T-1002");
    const selected = item("T-1002").element();
    const probe = document.createElement("div");
    probe.style.color = "var(--selection)";
    document.body.append(probe);
    const selection = getComputedStyle(probe).color;
    probe.remove();
    expect(getComputedStyle(selected).backgroundColor).toBe(selection);
    inCompact(() => {
      const items = list.getByRole("button").all();
      expect([items.length, items.every((each) => isTarget(each.element()))]).toStrictEqual([
        3,
        true,
      ]);
    });
  });
});

describe("MasterDetailList, for Tab", () => {
  test("is one stop for Tab, the first item while none is selected", async () => {
    await openBlotter();
    item("T-1001").element().focus();
    await userEvent.tab();
    await expect.element(resizeHandle).toHaveFocus();
    await userEvent.tab({ shift: true });
    await expect.element(item("T-1001")).toHaveFocus();
  });

  test("is one stop for Tab, the selected item", async () => {
    await openBlotter("?selected=T-1002");
    resizeHandle.element().focus();
    await userEvent.tab({ shift: true });
    await expect.element(item("T-1002")).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(list.element().contains(document.activeElement)).toBe(false);
  });

  test("moves its one stop for Tab to the item selected", async () => {
    await openBlotter("?selected=T-1002");
    await item("T-1003").click();
    await expect.element(item("T-1003")).toHaveAttribute("aria-current", "true");
    resizeHandle.element().focus();
    await userEvent.tab({ shift: true });
    await expect.element(item("T-1003")).toHaveFocus();
  });
});
