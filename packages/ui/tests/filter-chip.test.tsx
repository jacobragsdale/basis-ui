// @vitest-environment happy-dom
/* FilterChip: its button is named by what it removes, and the focus goes on to the next chip. */

import { useState } from "react";
import type { ReactElement } from "react";
import { expect, test } from "vite-plus/test";

import { FilterChip } from "#components/filter-chip.tsx";
import { expectAccessible, render, screen, userEvent } from "#testing/index.ts";

function Desks(): ReactElement {
  const [desks, setDesks] = useState(["Rates", "Credit", "Munis"]);
  return (
    <div>
      {desks.map((desk) => (
        <FilterChip
          key={desk}
          onRemove={() => {
            setDesks(desks.filter((other) => other !== desk));
          }}
        >
          <span>Desk:</span> {desk}
        </FilterChip>
      ))}
      <span>{desks.length} filters</span>
    </div>
  );
}

/** The accessible name of what has the focus, or none when nothing has. */
function focused(name: string): boolean {
  return document.activeElement === screen.queryByRole("button", { name });
}

test("is removed by a button named by its content, which hands the focus to the chip beside it", async () => {
  const { container } = render(<Desks />);
  await expectAccessible(container);
  await userEvent.click(screen.getByRole("button", { name: "Remove Desk: Credit" }));
  expect(screen.queryByText("Credit")).toBeNull();
  expect(focused("Remove Desk: Munis")).toBe(true);
  await userEvent.keyboard("{Enter}");
  expect(screen.getByText("1 filters")).toBeTruthy();
  expect(focused("Remove Desk: Rates")).toBe(true);
});
