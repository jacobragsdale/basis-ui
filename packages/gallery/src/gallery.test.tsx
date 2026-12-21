import { expectAccessible, render, screen, userEvent } from "@basis/ui/testing";
import { describe, expect, test } from "vite-plus/test";

import { Gallery } from "./gallery.tsx";

/** The orders shown, top to bottom, by their security. */
function securities(): readonly (string | null | undefined)[] {
  return [...document.querySelectorAll("#orders tbody tr")].map(
    (row) => row.querySelector("td")?.textContent,
  );
}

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

  test("searches, narrows and sorts the orders", async () => {
    const user = userEvent.setup();
    render(<Gallery />);
    expect(securities()).toEqual(["UST 4.625 2056", "UST 4.25 2036", "UST 3.875 2029"]);
    await user.click(screen.getByRole("button", { name: "Par" }));
    expect(securities()).toEqual(["UST 3.875 2029", "UST 4.25 2036", "UST 4.625 2056"]);
    await user.click(screen.getByRole("button", { name: "Buy" }));
    expect(securities()).toEqual(["UST 4.25 2036", "UST 4.625 2056"]);
    await user.keyboard("/2036");
    expect(securities()).toEqual(["UST 4.25 2036"]);
  });
});
