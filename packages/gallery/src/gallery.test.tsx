import { expectAccessible, render, screen, userEvent } from "@basis/ui/testing";
import { describe, expect, test } from "vite-plus/test";

import { Gallery } from "./gallery.tsx";

describe("@basis/ui gallery smoke", () => {
  test("renders core components and passes axe accessibility", async () => {
    const { container } = render(<Gallery />);
    expect(screen.getByRole("heading", { name: "@basis/ui Gallery" })).toBeTruthy();
    await expectAccessible(container);
  });

  test("toggles dark mode and switches tabs", async () => {
    const user = userEvent.setup();
    render(<Gallery />);
    await user.click(screen.getByRole("button", { name: "Dark mode" }));
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    await user.click(screen.getByRole("tab", { name: "Markdown" }));
    expect(screen.getByText("Fixed Income Summary")).toBeTruthy();
  });
});
