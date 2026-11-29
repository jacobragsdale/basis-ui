import "#styles.css";

import { describe, expect, test } from "vite-plus/test";
import { render } from "vitest-browser-react";

import { Workbench } from "./workbench.tsx";

const families = [
  "SectionHeader",
  "MetricStrip",
  "MasterDetail",
  "StatusDot",
  "CopyButton",
  "Timeline",
] as const;

describe("the workbench page", () => {
  test("shows every component of the family, in order, each in a region under its heading", async () => {
    const screen = await render(<Workbench />);
    const headings = screen.getByRole("heading", { level: 2 }).all();
    expect(headings.map((heading) => heading.element().textContent)).toStrictEqual([...families]);
    const missing = families.filter(
      (family) => screen.getByRole("region", { name: family }).query() === null,
    );
    expect(missing).toStrictEqual([]);
  });
});
