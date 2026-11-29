import "#styles.css";

import { MetricStrip } from "@basis/ui";
import { describe, expect, test } from "vite-plus/test";
import { render } from "vitest-browser-react";

import { portfolio } from "./samples.tsx";
import { computedColour, pixels } from "#pages/feedback-and-display/test-support.ts";

import { inCompact } from "./test-helpers.ts";

/** The strip's terms and the first line of each value. */
function pairs(root: ParentNode): readonly (readonly [string, string])[] {
  return [...root.querySelectorAll("[data-slot=metric-strip] > div")].map((item) => [
    item.querySelector("dt")?.textContent ?? "",
    item.querySelector("dd > span")?.textContent ?? "",
  ]);
}

/** The style of a strip's first value. */
function valueStyle(strip: Element): CSSStyleDeclaration {
  return getComputedStyle(strip.querySelector("dd > span") ?? document.body);
}

describe("MetricStrip", () => {
  test("is a description list of each label over its value, in order", async () => {
    const screen = await render(<MetricStrip metrics={portfolio} />);
    expect(pairs(screen.container)).toStrictEqual([
      ["Market value", "$412.8M"],
      ["DV01", "$182,400.00"],
      ["Yield", "4.31%"],
      ["Duration", "6.42"],
      ["OAS", "48\u00A0bp"],
    ]);
  });

  test("a rule in the edge colour divides each figure from the one before, and none starts the strip", async () => {
    const screen = await render(<MetricStrip metrics={portfolio} />);
    const items = [...screen.container.querySelectorAll("[data-slot=metric-strip] > div")];
    const rules = items.map((item) => getComputedStyle(item).borderLeftWidth);
    expect(rules).toStrictEqual(["0px", "1px", "1px", "1px", "1px"]);
    expect(getComputedStyle(items[1] ?? document.body).borderLeftColor).toBe(
      computedColour("var(--edge)"),
    );
  });

  test("a change shows its sign and arrow, in the gain colour where its direction is the good one", async () => {
    const screen = await render(<MetricStrip metrics={portfolio} />);
    const changes = [
      ...screen.container.querySelectorAll<HTMLElement>(
        "[data-slot=metric-strip-change] > [data-direction]",
      ),
    ];
    expect(
      changes.map((change) => [change.textContent, change.dataset["direction"]]),
    ).toStrictEqual([
      ["+0.42%", "gain"],
      ["-2,400.00", "loss"],
      ["+3.5\u00A0bp", "gain"],
    ]);
    const colours = changes.map((change) => getComputedStyle(change).color);
    // DV01 falling is good to the desk, and a rising yield is not.
    expect(colours).toStrictEqual([
      computedColour("var(--gain)"),
      computedColour("var(--gain)"),
      computedColour("var(--loss)"),
    ]);
    expect(changes.every((change) => change.querySelector("svg") !== null)).toBe(true);
  });

  test("its values are in tabular figures, a step smaller at sm", async () => {
    const screen = await render(
      <>
        <MetricStrip metrics={portfolio} data-testid="default" />
        <MetricStrip metrics={portfolio} size="sm" data-testid="sm" />
      </>,
    );
    inCompact(() => {
      const large = valueStyle(screen.getByTestId("default").element());
      const small = valueStyle(screen.getByTestId("sm").element());
      expect(large.fontVariantNumeric).toBe("tabular-nums");
      expect(pixels(large.fontSize)).toBeGreaterThan(pixels(small.fontSize));
    });
  });
});
