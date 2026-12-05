// @vitest-environment happy-dom
/* MasterDetail's list keeps one Tab stop, the current item's, and writes an item's tabIndex only where it changes: a
 * change of the current item restyles the two items it moves between, not every item of a list of hundreds. */

import { cleanup, render, waitFor } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";

import { MasterDetailItem, MasterDetailList } from "#index.ts";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const trades = Array.from({ length: 60 }, (_unused, index) => `T-${String(1000 + index)}`);

function Trades({ selected }: { readonly selected: string | undefined }): ReactElement {
  return (
    <MasterDetailList aria-label="Trades">
      {trades.map((id) => (
        <MasterDetailItem key={id} selected={id === selected}>
          {id}
        </MasterDetailItem>
      ))}
    </MasterDetailList>
  );
}

describe("the list's Tab stop", () => {
  test("moves between two items, writing those two alone", async () => {
    const { rerender, getByText } = render(<Trades selected={undefined} />);
    await waitFor(() => {
      expect(getByText("T-1000").closest("button")?.tabIndex).toBe(0);
    });
    const written = vi.spyOn(HTMLElement.prototype, "tabIndex", "set");
    rerender(<Trades selected="T-1010" />);
    await waitFor(() => {
      expect(getByText("T-1010").closest("button")?.tabIndex).toBe(0);
    });
    expect(getByText("T-1000").closest("button")?.tabIndex).toBe(-1);
    expect(written).toHaveBeenCalledTimes(2);
  });
});
