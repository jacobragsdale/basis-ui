/* A disabled button's reason, which shows for the pointer as it does for the keyboard. */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import "#styles/styles.css";
import { Button, TooltipProvider } from "#index.ts";

afterEach(cleanup);

describe("a disabled Button with a disabledReason", () => {
  test("shows the reason on hover and on focus, and takes no click", async () => {
    const send = vi.fn<() => void>();
    render(
      <TooltipProvider>
        <Button disabled disabledReason="Needs approval" onClick={send}>
          Send
        </Button>
        <p>Elsewhere</p>
      </TooltipProvider>,
    );
    const button = screen.getByRole("button", { name: "Send" });
    await userEvent.tab();
    expect(document.activeElement).toBe(button);
    expect(await screen.findByText("Needs approval")).toBeTruthy();
    await userEvent.click(screen.getByText("Elsewhere"));
    await vi.waitFor(() => {
      expect(screen.queryByText("Needs approval")).toBeNull();
    });
    await userEvent.hover(button, { timeout: 2000 });
    expect(await screen.findByText("Needs approval")).toBeTruthy();
    // Without `force`, Playwright waits for the button to be enabled.
    await userEvent.click(button, { force: true });
    expect(send).not.toHaveBeenCalled();
  });
});
