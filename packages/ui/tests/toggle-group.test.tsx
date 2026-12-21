// @vitest-environment happy-dom
/* ToggleGroup's value: the pressed toggle's own, or null, without `multiple`, and a list with it. */

import { useState } from "react";
import type { ReactElement } from "react";
import { expect, test, vi } from "vite-plus/test";

import { ToggleGroup, ToggleGroupItem } from "#components/toggle-group.tsx";
import { render, screen, userEvent } from "#testing/index.ts";

const items = [
  <ToggleGroupItem key="1m" value="1m">
    1M
  </ToggleGroupItem>,
  <ToggleGroupItem key="3m" value="3m">
    3M
  </ToggleGroupItem>,
];

/** The names of the toggles pressed. */
function pressed(): (string | null)[] {
  return screen.queryAllByRole("button", { pressed: true }).map((toggle) => toggle.textContent);
}

test("holds one value, and gives null once the pressed toggle is pressed again", async () => {
  const changed = vi.fn<(range: string | null) => void>();
  function Ranges(): ReactElement {
    const [range, setRange] = useState<string | null>("1m");
    return (
      <ToggleGroup
        aria-label="Range"
        value={range}
        onValueChange={(next) => {
          changed(next);
          setRange(next);
        }}
      >
        {items}
      </ToggleGroup>
    );
  }
  render(<Ranges />);
  expect(pressed()).toEqual(["1M"]);
  await userEvent.click(screen.getByRole("button", { name: "3M" }));
  expect(pressed()).toEqual(["3M"]);
  await userEvent.click(screen.getByRole("button", { name: "3M" }));
  expect(pressed()).toEqual([]);
  expect(changed.mock.calls).toEqual([["3m"], [null]]);
});

test("starts at a default value it then holds itself", async () => {
  render(
    <ToggleGroup aria-label="Range" defaultValue="3m">
      {items}
    </ToggleGroup>,
  );
  expect(pressed()).toEqual(["3M"]);
  await userEvent.click(screen.getByRole("button", { name: "1M" }));
  expect(pressed()).toEqual(["1M"]);
});

test("holds a list with multiple", async () => {
  const changed = vi.fn<(ranges: readonly string[]) => void>();
  render(
    <ToggleGroup
      aria-label="Range"
      multiple
      defaultValue={["1m"]}
      onValueChange={(next) => {
        changed(next);
      }}
    >
      {items}
    </ToggleGroup>,
  );
  await userEvent.click(screen.getByRole("button", { name: "3M" }));
  expect(pressed()).toEqual(["1M", "3M"]);
  expect(changed.mock.calls).toEqual([[["1m", "3m"]]]);
});
