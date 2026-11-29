import "#styles.css";

import { StatusDot } from "@basis/ui";
import { describe, expect, test } from "vite-plus/test";
import { render } from "vitest-browser-react";

import { computedColour } from "#pages/feedback-and-display/test-support.ts";

import { inCompact } from "./test-helpers.ts";

describe("StatusDot", () => {
  test("with a label, shows it beside a dot that assistive technology skips", async () => {
    const screen = await render(<StatusDot variant="success">Settled</StatusDot>);
    await expect.element(screen.getByText("Settled")).toBeVisible();
    const dot = screen.container.querySelector("[data-slot=status-dot] > span");
    expect(dot?.getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByRole("img").query()).toBeNull();
  });

  test("alone, is an image named by its aria-label", async () => {
    const screen = await render(<StatusDot variant="warning" aria-label="Pending allocation" />);
    await expect.element(screen.getByRole("img", { name: "Pending allocation" })).toBeVisible();
  });

  test("each variant fills the dot with its status's colour, whole", async () => {
    const variants = [
      ["neutral", "var(--muted-foreground)"],
      ["success", "var(--success)"],
      ["warning", "var(--warning)"],
      ["info", "var(--info)"],
      ["destructive", "var(--destructive)"],
    ] as const;
    const screen = await render(
      <>
        {variants.map(([variant]) => (
          <StatusDot key={variant} variant={variant} aria-label={variant} />
        ))}
      </>,
    );
    const colours = variants.map(
      ([variant]) =>
        getComputedStyle(screen.getByRole("img", { name: variant }).element()).backgroundColor,
    );
    expect(colours).toStrictEqual(variants.map(([, token]) => computedColour(token)));
  });

  test("is a circle of 6 px in the compact density", async () => {
    const screen = await render(<StatusDot aria-label="Booked" />);
    inCompact(() => {
      const box = screen.getByRole("img", { name: "Booked" }).element().getBoundingClientRect();
      expect([box.width, box.height]).toStrictEqual([6, 6]);
    });
  });
});
