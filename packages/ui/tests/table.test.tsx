// @vitest-environment happy-dom
/* A heading that sorts its column, and a row the user can choose, each holding no state of its own. */

import { useState } from "react";
import type { ReactElement } from "react";
import { createPortal } from "react-dom";
import { describe, expect, test, vi } from "vite-plus/test";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#components/table.tsx";
import type { SortDirection } from "#components/table.tsx";
import { expectAccessible, render, screen, userEvent } from "#testing/index.ts";

const cusips = ["000000AA0", "000000AB8", "000000AC6"];

describe("a heading that sorts", () => {
  test("asks for ascending first, then the other order each press, and names the order it is in", async () => {
    const asked = vi.fn<(direction: SortDirection) => void>();
    function Sorted(): ReactElement {
      const [order, setOrder] = useState<SortDirection>();
      return (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>CUSIP</TableHead>
              <TableHead
                variant="numeric"
                sorted={order}
                onSort={(next) => {
                  asked(next);
                  setOrder(next);
                }}
              >
                Price
              </TableHead>
            </TableRow>
          </TableHeader>
        </Table>
      );
    }
    render(<Sorted />);
    const heading = screen.getByRole("columnheader", { name: "Price" });
    expect(heading.getAttribute("aria-sort")).toBe("none");
    expect(screen.getByRole("columnheader", { name: "CUSIP" }).hasAttribute("aria-sort")).toBe(
      false,
    );
    const seen: (string | null)[] = [];
    for (let press = 0; press < 3; press += 1) {
      // oxlint-disable-next-line no-await-in-loop -- each press follows the last.
      await userEvent.click(screen.getByRole("button", { name: "Price" }));
      seen.push(heading.getAttribute("aria-sort"));
    }
    expect(seen).toEqual(["ascending", "descending", "ascending"]);
    expect(asked.mock.calls).toEqual([["ascending"], ["descending"], ["ascending"]]);
  });
});

/** A table of three rows the user can choose from, each with a button of its own; the second row also draws `extra`. */
function Choosing({
  chosen,
  onOpen,
  onSelect,
  extra,
}: {
  readonly chosen?: string;
  readonly onOpen?: () => void;
  readonly onSelect: (cusip: string) => void;
  readonly extra?: ReactElement;
}): ReactElement {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>CUSIP</TableHead>
          <TableHead>Action</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {cusips.map((cusip) => (
          <TableRow
            key={cusip}
            selected={cusip === chosen}
            onSelect={() => {
              onSelect(cusip);
            }}
            onDoubleClick={onOpen}
          >
            <TableCell>{cusip}</TableCell>
            <TableCell>
              <button type="button">Sell {cusip}</button>
              {cusip === cusips[1] ? extra : null}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

describe("a row that can be chosen", () => {
  test("is chosen by a click, but not by one on a control in it or in a menu it opened", async () => {
    const chosen = vi.fn<(cusip: string) => void>();
    const { container } = render(
      <Choosing
        chosen="000000AB8"
        onSelect={chosen}
        extra={createPortal(<p tabIndex={-1}>A menu elsewhere</p>, document.body)}
      />,
    );
    expect(screen.getByRole("row", { selected: true }).textContent).toContain("000000AB8");
    await expectAccessible(container);
    await userEvent.click(screen.getByRole("button", { name: "Sell 000000AA0" }));
    await userEvent.click(screen.getByText("A menu elsewhere"));
    expect(chosen).not.toHaveBeenCalled();
    await userEvent.click(screen.getByText("000000AC6"));
    expect(chosen.mock.calls).toEqual([["000000AC6"]]);
  });

  test("is chosen from the keyboard, which moves between the rows and leaves a control's keys to it", async () => {
    const chosen = vi.fn<(cusip: string) => void>();
    render(<Choosing onSelect={chosen} />);
    await userEvent.tab();
    await userEvent.keyboard("{ArrowDown}{Enter}{End}{ArrowDown} {Home}{ArrowUp}{Enter}");
    expect(chosen.mock.calls).toEqual([["000000AB8"], ["000000AC6"], ["000000AA0"]]);
    await userEvent.tab();
    expect(document.activeElement?.textContent).toBe("Sell 000000AA0");
    await userEvent.keyboard("{Enter}{ArrowDown}");
    expect(chosen).toHaveBeenCalledTimes(3);
    expect(document.activeElement?.textContent).toBe("Sell 000000AA0");
  });

  test("keeps the page's own handlers, and a row that cannot be chosen takes no focus", async () => {
    const opened = vi.fn<() => void>();
    render(<Choosing onOpen={opened} onSelect={() => undefined} />);
    await userEvent.dblClick(screen.getByText("000000AA0"));
    expect(opened).toHaveBeenCalledOnce();
    expect(screen.getAllByRole("row")[0]?.hasAttribute("tabindex")).toBe(false);
  });
});
