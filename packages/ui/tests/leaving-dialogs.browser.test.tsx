/* The dialogs that hold a user: UnsavedChangesGuard asks only when the page is left, and TypedConfirmDialog stays
 * while its action runs. */

import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import { act, cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { useState } from "react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";

import "#styles/styles.css";
import { TypedConfirmDialog, UnsavedChangesGuard } from "#index.ts";

afterEach(cleanup);

/** Whether a dialog is open, rather than closed and still fading out. */
function dialogOpen(): boolean {
  return document.querySelector('[role="alertdialog"][data-open]') !== null;
}

describe(UnsavedChangesGuard, () => {
  test("asks for another path, and not for a change of the page's own search or hash", async () => {
    const root = createRootRoute();
    const ticket = createRoute({
      component: () => <UnsavedChangesGuard when />,
      getParentRoute: () => root,
      path: "/ticket",
    });
    const trades = createRoute({ getParentRoute: () => root, path: "/trades" });
    const history = createMemoryHistory({ initialEntries: ["/ticket"] });
    const router = createRouter({ history, routeTree: root.addChildren([ticket, trades]) });
    await act(async () => {
      await router.load();
    });
    render(<RouterProvider router={router} />);
    await act(async () => {
      history.push("/ticket?tab=fees#total");
      await Promise.resolve();
    });
    expect(history.location.href).toBe("/ticket?tab=fees#total");
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await act(async () => {
      history.push("/trades");
      await Promise.resolve();
    });
    expect(await screen.findByRole("alertdialog")).toBeTruthy();
    expect(history.location.pathname).toBe("/ticket");
  });
});

function DeleteBook({ onConfirm }: { readonly onConfirm: () => Promise<void> }): ReactElement {
  const [open, setOpen] = useState(true);
  return (
    <TypedConfirmDialog
      open={open}
      onOpenChange={setOpen}
      title="Delete the book Rates?"
      description="This cannot be undone."
      confirmText="Rates"
      actionLabel="Delete book"
      onConfirm={onConfirm}
    />
  );
}

describe(TypedConfirmDialog, () => {
  test("stays open on Escape while its action runs, and closes once it is done", async () => {
    const user = userEvent.setup();
    const running = Promise.withResolvers<undefined>();
    render(<DeleteBook onConfirm={async () => running.promise} />);
    await user.type(screen.getByRole("textbox"), "Rates{Enter}");
    await user.keyboard("{Escape}");
    expect(dialogOpen()).toBe(true);
    running.resolve(undefined);
    await vi.waitFor(() => {
      expect(dialogOpen()).toBe(false);
    });
  });

  test("closes on Escape before its action runs, and after it fails", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<DeleteBook onConfirm={async () => Promise.resolve()} />);
    await user.keyboard("{Escape}");
    expect(dialogOpen()).toBe(false);
    unmount();
    render(<DeleteBook onConfirm={async () => Promise.reject(new Error("The book is locked."))} />);
    await user.type(screen.getByRole("textbox"), "Rates{Enter}");
    expect(await screen.findByText("The book is locked.")).toBeTruthy();
    await user.keyboard("{Escape}");
    expect(dialogOpen()).toBe(false);
  });
});
