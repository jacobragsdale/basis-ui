import "#styles.css";

import {
  Button,
  Sidebar,
  SidebarContent,
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
} from "@basis/ui";
import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { SidebarParts, SidebarShell } from "./sidebar.tsx";
import {
  all,
  atDesktopWidth,
  atPhoneWidth,
  forgetSidebar,
  inCompactDensity,
  isTarget,
  only,
  sidebarCookie,
  sizeOf,
} from "./test-helpers.ts";

/** A colour as the browser computes it, such as `var(--foreground)`, so it compares with a computed style. */
function colourOf(value: string): string {
  const probe = document.createElement("div");
  probe.style.color = value;
  document.body.append(probe);
  const { color } = getComputedStyle(probe);
  probe.remove();
  return color;
}

/** The sidebar's state, `expanded` or `collapsed`, as its `data-state` says. */
function stateOf(root: ParentNode): string | undefined {
  return only(root, '[data-slot="sidebar"]').dataset["state"];
}

/** The width of the sidebar's panel, in CSS pixels. */
function panelWidth(root: ParentNode): number {
  return sizeOf(only(root, '[data-slot="sidebar-container"]'))[0];
}

describe("Sidebar, folding", () => {
  beforeEach(async () => {
    await atDesktopWidth();
    await forgetSidebar();
  });

  afterEach(async () => {
    await forgetSidebar();
  });

  test("its trigger is a button named Toggle Sidebar, and its pages are links named by their text", async () => {
    const screen = await render(<SidebarShell />);
    await expect
      .element(screen.getByRole("button", { name: "Toggle Sidebar" }).first())
      .toBeVisible();
    await expect.element(screen.getByRole("link", { name: "Positions" })).toBeVisible();
    await expect
      .element(screen.getByRole("link", { name: "Positions" }))
      .toHaveAttribute("data-active");
  });

  test("the trigger folds it to its 48 px icon rail and unfolds it to 256 px", async () => {
    const screen = await render(<SidebarShell />);
    const trigger = only(screen.container, '[data-slot="sidebar-trigger"]');
    expect([stateOf(screen.container), panelWidth(screen.container)]).toStrictEqual([
      "expanded",
      256,
    ]);
    await userEvent.click(trigger);
    expect(stateOf(screen.container)).toBe("collapsed");
    // The panel folds over the theme's short transition, while the page beside it moves at once.
    await expect.poll(() => panelWidth(screen.container)).toBe(48);
    await userEvent.click(trigger);
    expect(stateOf(screen.container)).toBe("expanded");
    await expect.poll(() => panelWidth(screen.container)).toBe(256);
  });

  test("Ctrl+B folds and unfolds it", async () => {
    const screen = await render(<SidebarShell />);
    await userEvent.keyboard("{Control>}b{/Control}");
    expect(stateOf(screen.container)).toBe("collapsed");
    await userEvent.keyboard("{Control>}b{/Control}");
    expect(stateOf(screen.container)).toBe("expanded");
  });

  test("onOpenChange without open hears each change, and the sidebar still folds", async () => {
    const onOpenChange = vi.fn<(open: boolean) => void>();
    const screen = await render(
      <SidebarProvider onOpenChange={onOpenChange}>
        <Sidebar>
          <SidebarContent>Pages</SidebarContent>
        </Sidebar>
        <SidebarInset render={<div />}>
          <SidebarTrigger />
        </SidebarInset>
      </SidebarProvider>,
    );
    await userEvent.click(only(screen.container, '[data-slot="sidebar-trigger"]'));
    expect(stateOf(screen.container)).toBe("collapsed");
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false);
  });

  test("the rail folds it too, and stays out of the tab order", async () => {
    const screen = await render(<SidebarShell />);
    const rail = only(screen.container, '[data-slot="sidebar-rail"]');
    expect(rail.tabIndex).toBe(-1);
    await userEvent.click(rail);
    expect(stateOf(screen.container)).toBe("collapsed");
  });

  test("it remembers being folded in the basis-ui-sidebar cookie, which a new page follows over defaultOpen", async () => {
    const first = await render(<SidebarShell defaultOpen />);
    await userEvent.click(only(first.container, '[data-slot="sidebar-trigger"]'));
    expect(sidebarCookie()).toBe("basis-ui-sidebar=false");
    await first.unmount();
    const second = await render(<SidebarShell defaultOpen />);
    expect(stateOf(second.container)).toBe("collapsed");
    await userEvent.click(only(second.container, '[data-slot="sidebar-trigger"]'));
    expect(sidebarCookie()).toBe("basis-ui-sidebar=true");
  });

  test("without a cookie, it starts as defaultOpen says", async () => {
    const screen = await render(<SidebarShell defaultOpen={false} />);
    expect(stateOf(screen.container)).toBe("collapsed");
  });
});

/** A frame whose trigger comes before the sidebar, so Tab from the trigger passes through the sidebar, while it is in
 * the tab order, on its way to the page's Export. */
function TriggerFirst({
  collapsible,
}: {
  readonly collapsible: "offcanvas" | "icon";
}): ReactElement {
  return (
    <div className="h-80 overflow-hidden rounded-xl border contain-layout">
      <SidebarProvider className="h-full min-h-0">
        <SidebarTrigger />
        <Sidebar collapsible={collapsible} className="h-full">
          <SidebarContent>
            <a href="#positions">Positions</a>
          </SidebarContent>
        </Sidebar>
        <SidebarInset render={<div />}>
          <Button>Export</Button>
        </SidebarInset>
      </SidebarProvider>
    </div>
  );
}

describe("Sidebar, folded, for the keyboard and a screen reader", () => {
  beforeEach(async () => {
    await atDesktopWidth();
    await forgetSidebar();
  });

  afterEach(async () => {
    await forgetSidebar();
  });

  test("off the canvas, it leaves the tab order and the accessibility tree", async () => {
    const screen = await render(<TriggerFirst collapsible="offcanvas" />);
    const link = screen.getByRole("link", { name: "Positions" }).element();
    screen.getByRole("button", { name: "Toggle Sidebar" }).element().focus();
    await userEvent.keyboard("{Enter}");
    expect(stateOf(screen.container)).toBe("collapsed");
    await userEvent.tab();
    await expect.element(screen.getByRole("button", { name: "Export" })).toHaveFocus();
    // The role locator does not read `inert`, so the link is held to what Chrome does with it: an inert subtree is
    // out of the accessibility tree, and its elements take no focus, even from script.
    if (link instanceof HTMLElement) {
      link.focus();
    }
    expect([link.closest("[inert]") !== null, document.activeElement === link]).toStrictEqual([
      true,
      false,
    ]);
  });

  test("folded to its icons, it stays in the tab order", async () => {
    const screen = await render(<TriggerFirst collapsible="icon" />);
    screen.getByRole("button", { name: "Toggle Sidebar" }).element().focus();
    await userEvent.keyboard("{Enter}");
    expect(stateOf(screen.container)).toBe("collapsed");
    await userEvent.tab();
    await expect.element(screen.getByRole("link", { name: "Positions" })).toHaveFocus();
  });
});

describe("Sidebar, its parts", () => {
  beforeEach(async () => {
    await atDesktopWidth();
    await forgetSidebar();
  });

  afterEach(async () => {
    await forgetSidebar();
  });

  test("folded to its rail, a page's tooltip names it", async () => {
    const screen = await render(<SidebarShell defaultOpen={false} />);
    await userEvent.hover(screen.getByRole("link", { name: "Settlements" }));
    await expect
      .element(screen.getByText("Settlements", { exact: true }).last())
      .toHaveAttribute("data-slot", "tooltip-content");
  });

  test("off the canvas, folded, its panel leaves the frame", async () => {
    const screen = await render(<SidebarShell collapsible="offcanvas" side="right" />);
    const frame = screen.container.firstElementChild;
    // The frame's inner right edge, inside its border: the edge of the box the fixed panel is placed in.
    const inside =
      frame === null
        ? 0
        : frame.getBoundingClientRect().left + frame.clientLeft + frame.clientWidth;
    await userEvent.click(only(screen.container, '[data-slot="sidebar-trigger"]'));
    // It slides out over the theme's short transition.
    await expect
      .poll(
        () =>
          only(screen.container, '[data-slot="sidebar-container"]').getBoundingClientRect().left,
      )
      .toBeGreaterThanOrEqual(inside);
  });

  test("below the md breakpoint, the trigger opens it as a dialog named Sidebar", async () => {
    await atPhoneWidth();
    const screen = await render(<SidebarShell />);
    await userEvent.click(only(screen.container, '[data-slot="sidebar-trigger"]'));
    const sheet = screen.getByRole("dialog", { name: "Sidebar" });
    await expect.element(sheet).toBeVisible();
    await expect.element(sheet.getByRole("link", { name: "History" })).toBeVisible();
    await userEvent.keyboard("{Escape}");
    await expect.element(sheet).not.toBeInTheDocument();
  });

  test("its buttons and links stay 24 px targets in the compact density", async () => {
    await inCompactDensity(async () => {
      const screen = await render(<SidebarParts />);
      const controls = all(screen.container, "button, a");
      expect(controls.filter((control) => !isTarget(control))).toStrictEqual([]);
      const shell = await render(<SidebarShell />);
      expect(isTarget(only(shell.container, '[data-slot="sidebar-trigger"]'))).toBe(true);
    });
  });

  test("the current page's item is the foreground colour at medium weight, the others muted", async () => {
    const screen = await render(<SidebarShell />);
    // The pointer an earlier test left over an item would hover it, so it moves to the page.
    await screen.getByRole("button", { name: "Toggle Sidebar" }).first().hover();
    const [current, other] = ["Positions", "Reports"].map((name) =>
      getComputedStyle(screen.getByRole("link", { name }).element()),
    );
    expect([current?.color, current?.fontWeight]).toStrictEqual([
      colourOf("var(--foreground)"),
      "500",
    ]);
    expect([other?.color, other?.fontWeight]).toStrictEqual([
      colourOf("var(--muted-foreground)"),
      "400",
    ]);
  });

  test("on the icon rail, each page's button is a square of size-8", async () => {
    const screen = await render(<SidebarShell defaultOpen={false} />);
    expect(sizeOf(screen.getByRole("link", { name: "Reports" }).element())).toStrictEqual([32, 32]);
  });
});
