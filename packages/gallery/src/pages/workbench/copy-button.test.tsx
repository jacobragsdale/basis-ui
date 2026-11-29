import "#styles.css";

import { CopyButton } from "@basis/ui";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { render } from "vitest-browser-react";

import { computedColour } from "#pages/feedback-and-display/test-support.ts";

import { inCompact, isTarget } from "./test-helpers.ts";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("CopyButton", () => {
  test("is a button named by its label, at least 24 px across in the compact density", async () => {
    const screen = await render(<CopyButton value="91282CLN9" label="Copy CUSIP" />);
    const button = screen.getByRole("button", { name: "Copy CUSIP" });
    await expect.element(button).toBeVisible();
    inCompact(() => {
      expect(isTarget(button.element())).toBe(true);
    });
  });

  test("copies its value, then shows a check and says Copied", async () => {
    const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    const onCopied = vi.fn<(value: string) => void>();
    const screen = await render(
      <CopyButton value="91282CLN9" label="Copy CUSIP" onCopied={onCopied} />,
    );
    const button = screen.getByRole("button", { name: "Copy CUSIP" });
    const before = button.element().innerHTML;
    await button.click();
    expect(writeText).toHaveBeenCalledWith("91282CLN9");
    expect(onCopied).toHaveBeenCalledWith("91282CLN9");
    await expect.element(screen.getByRole("status")).toHaveTextContent("Copied");
    expect(button.element().innerHTML).not.toBe(before);
  });

  test("after a copy, its icon takes the success colour", async () => {
    vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    const screen = await render(<CopyButton value="91282CLN9" label="Copy CUSIP" />);
    const button = screen.getByRole("button", { name: "Copy CUSIP" });
    await button.click();
    await expect.element(button).toHaveAttribute("data-copied", "");
    const icon = button.element().querySelector("svg") ?? document.body;
    expect(getComputedStyle(icon).color).toBe(computedColour("var(--success)"));
  });

  test("turns back to its copy icon about a second after", async () => {
    vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    const screen = await render(<CopyButton value="91282CLN9" label="Copy CUSIP" />);
    const button = screen.getByRole("button", { name: "Copy CUSIP" });
    const before = button.element().innerHTML;
    await button.click();
    await expect.element(button).toHaveAttribute("data-copied", "");
    await expect
      .poll(() => Object.hasOwn(button.element().dataset, "copied"), { timeout: 2000 })
      .toBe(false);
    await expect.element(screen.getByRole("status")).toHaveTextContent("");
    expect(button.element().innerHTML).toBe(before);
  });

  test("changes no size or place when it copies, since only its colour and icon change", async () => {
    vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
    const screen = await render(<CopyButton value="T-1001" label="Copy trade id" />);
    const button = screen.getByRole("button", { name: "Copy trade id" });
    const box = JSON.stringify(button.element().getBoundingClientRect());
    expect(getComputedStyle(button.element()).transitionProperty).not.toContain("transform");
    await button.click();
    await expect.element(button).toHaveAttribute("data-copied", "");
    expect(JSON.stringify(button.element().getBoundingClientRect())).toBe(box);
  });

  test("a copy the browser refuses shows no check", async () => {
    const writeText = vi
      .spyOn(navigator.clipboard, "writeText")
      .mockRejectedValue(new Error("Not allowed."));
    const screen = await render(<CopyButton value="T-1001" label="Copy trade id" />);
    const button = screen.getByRole("button", { name: "Copy trade id" });
    await button.click();
    await expect.poll(() => writeText.mock.settledResults[0]?.type).toBe("rejected");
    await Promise.resolve();
    expect(Object.hasOwn(button.element().dataset, "copied")).toBe(false);
    await expect.element(screen.getByRole("status")).toHaveTextContent("");
  });
});
