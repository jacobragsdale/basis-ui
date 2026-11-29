import "#styles.css";

import { Button, SectionHeader } from "@basis/ui";
import { describe, expect, test } from "vite-plus/test";
import { render } from "vitest-browser-react";

import { pixels } from "#pages/feedback-and-display/test-support.ts";

import { inCompact } from "./test-helpers.ts";

describe("SectionHeader", () => {
  test("is a heading at its level, its count beside it and outside its name, its description and actions after", async () => {
    const screen = await render(
      <SectionHeader
        title="Open orders"
        count={12}
        description="Working on the desk"
        actions={<Button size="sm">New order</Button>}
      />,
    );
    const heading = screen.getByRole("heading", { level: 2, name: "Open orders", exact: true });
    await expect.element(heading).toBeVisible();
    await expect.element(screen.getByText("12", { exact: true })).toBeVisible();
    await expect.element(screen.getByText("Working on the desk")).toBeVisible();
    const action = screen.getByRole("button", { name: "New order" }).element();
    expect(action.getBoundingClientRect().left).toBeGreaterThan(
      heading.element().getBoundingClientRect().right,
    );
  });

  test("h3 makes it a heading of the third level", async () => {
    const screen = await render(<SectionHeader level="h3" title="Positions" />);
    await expect
      .element(screen.getByRole("heading", { level: 3, name: "Positions" }))
      .toBeVisible();
  });

  test("its title is 16 px, at the theme's heading weight", async () => {
    const screen = await render(<SectionHeader title="Positions" />);
    inCompact(() => {
      const style = getComputedStyle(screen.getByRole("heading").element());
      expect(pixels(style.fontSize)).toBe(16);
      expect(style.fontWeight).toBe("600");
    });
  });
});
