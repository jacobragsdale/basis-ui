// @vitest-environment happy-dom
/* A figure's change, which StatCard and MetricStrip write alike, and StatCard's tone and link. */

import { createElement } from "react";
import { expect, test } from "vite-plus/test";

import { MetricStrip } from "#components/metric-strip.tsx";
import { StatCard } from "#components/stat-card.tsx";
import { expectAccessible, render, screen } from "#testing/index.ts";

/** The class that colours a change, by the text it shows. */
function toneClass(text: string): string | undefined {
  return screen.getByText(text).className.match(/text-(?:gain|loss|muted-foreground)/u)?.[0];
}

test("StatCard and MetricStrip write a change with a sign, an arrow and the colour its direction means", () => {
  const { container } = render(
    <>
      <StatCard label="Yield" value="4.3%" change={{ as: "bps", rising: "loss", value: 0.0012 }} />
      <MetricStrip metrics={[{ change: { value: -0.021 }, label: "NAV", value: "1.2bn" }]} />
      <StatCard label="Duration" value="6.4" change={{ value: 0 }} />
    </>,
  );
  expect([toneClass("+12.00 bp"), toneClass("-2.10%"), toneClass("0.00%")]).toEqual([
    "text-loss",
    "text-loss",
    "text-muted-foreground",
  ]);
  // One arrow each for the rise and the fall, and none for no change.
  expect(container.querySelectorAll("svg")).toHaveLength(2);
});

test("a comparison's distance takes its sign and colour, and no arrow", () => {
  const { container } = render(
    <StatCard
      label="NAV"
      value="1.2bn"
      comparison={{ difference: -0.012, label: "Target", rising: "loss", value: "1.3bn" }}
    />,
  );
  expect(toneClass("-1.20%")).toBe("text-gain");
  expect(container.querySelector("svg")).toBeNull();
});

test("a link names the page by the label, and a tone colours the value", async () => {
  const { container } = render(
    <StatCard
      label="Failed trades"
      value="3"
      tone="destructive"
      link={createElement("a", { href: "/trades?status=failed" })}
    />,
  );
  expect(screen.getByRole("link", { name: "Failed trades" }).getAttribute("href")).toBe(
    "/trades?status=failed",
  );
  expect(screen.getByText("3").className).toContain("text-destructive");
  expect(container.querySelector("[data-slot=status-dot]")?.getAttribute("data-variant")).toBe(
    "destructive",
  );
  await expectAccessible(container);
});
