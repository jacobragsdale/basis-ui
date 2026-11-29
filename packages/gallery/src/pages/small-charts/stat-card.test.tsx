import "#styles.css";
/* StatCard's comparison and small size, rendered alone. */

import { StatCard } from "@basis/ui";
import { describe, expect, test } from "vite-plus/test";
import { render } from "vitest-browser-react";

/** A colour as the browser computes it, so it compares with a computed style. */
function computedColour(value: string): string {
  const probe = document.createElement("div");
  probe.style.color = value;
  document.body.append(probe);
  const { color } = getComputedStyle(probe);
  probe.remove();
  return color;
}

describe("StatCard's comparison and size", () => {
  test("its value is in tabular figures", async () => {
    const screen = await render(<StatCard label="NAV" value="1,111.1" />);
    expect(getComputedStyle(screen.getByText("1,111.1").element()).fontVariantNumeric).toBe(
      "tabular-nums",
    );
  });

  test("a comparison shows the figure and the value's signed distance in the colour its direction means", async () => {
    const screen = await render(
      <>
        <StatCard
          label="AUM"
          value="$4.12B"
          comparison={{ difference: 0.03, label: "Target", value: "$4.00B" }}
        />
        <StatCard
          label="Duration"
          value="6.4"
          comparison={{
            as: "num",
            decimals: 1,
            difference: 0.3,
            label: "Prior",
            rising: "loss",
            value: "6.1",
          }}
        />
      </>,
    );
    await expect.element(screen.getByText("Target")).toBeVisible();
    await expect.element(screen.getByText("$4.00B")).toBeVisible();
    const above = screen.getByText("+3.00%");
    await expect.element(above).toHaveAttribute("data-direction", "gain");
    expect(getComputedStyle(above.element()).color).toBe(computedColour("var(--gain)"));
    expect(above.element().querySelector("svg")).toBeNull();
    expect(getComputedStyle(screen.getByText("+0.3").element()).color).toBe(
      computedColour("var(--loss)"),
    );
  });

  test("size=sm sets a smaller value than the default", async () => {
    const screen = await render(
      <>
        <StatCard label="Large" value="111" />
        <StatCard label="Small" value="222" size="sm" />
      </>,
    );
    const [large, small] = ["111", "222"].map((text) =>
      Number(getComputedStyle(screen.getByText(text).element()).fontSize.replace(/px$/u, "")),
    );
    expect(small).toBeLessThan(large ?? 0);
  });
});
