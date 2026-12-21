/* Which shortcuts wait for what has focus: Enter and Space go to a focused control that acts on them, and a popover's
 * own shortcuts run while it is open. */

import { cleanup, render, screen } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";

import "#styles/styles.css";
import {
  Checkbox,
  Popover,
  PopoverContent,
  PopoverTrigger,
  ShortcutProvider,
  Tabs,
  TabsList,
  TabsTrigger,
  useShortcut,
} from "#index.ts";

afterEach(cleanup);

function Shortcut({ keys, run }: { readonly keys: string; readonly run: () => void }): null {
  useShortcut(keys, `Run ${keys}`, run);
  return null;
}

/** A page of shortcuts on Enter and Space, with `children` in it. */
function page(run: (keys: string) => void, children: ReactNode): ReactElement {
  return (
    <ShortcutProvider>
      {["enter", "space"].map((keys) => (
        <Shortcut
          key={keys}
          keys={keys}
          run={() => {
            run(keys);
          }}
        />
      ))}
      {children}
    </ShortcutProvider>
  );
}

describe("a shortcut on Enter or Space", () => {
  test("leaves both keys to a focused button", async () => {
    const run = vi.fn<(keys: string) => void>();
    const sort = vi.fn<() => void>();
    render(
      page(
        run,
        <button type="button" onClick={sort}>
          Sort
        </button>,
      ),
    );
    screen.getByRole("button", { name: "Sort" }).focus();
    await userEvent.keyboard("{Enter}");
    await userEvent.keyboard(" ");
    expect(sort).toHaveBeenCalledTimes(2);
    expect(run).not.toHaveBeenCalled();
  });

  test("leaves both keys to a focused link, checkbox, tab or summary", async () => {
    const run = vi.fn<(keys: string) => void>();
    render(
      page(
        run,
        <>
          <a href="#trades" data-testid="link">
            Trades
          </a>
          <Checkbox aria-label="Pick" data-testid="checkbox" />
          <Tabs defaultValue="all">
            <TabsList>
              <TabsTrigger value="all" data-testid="tab">
                All
              </TabsTrigger>
            </TabsList>
          </Tabs>
          <details>
            <summary data-testid="summary">More</summary>
          </details>
        </>,
      ),
    );
    for (const id of ["link", "checkbox", "tab", "summary"]) {
      screen.getByTestId(id).focus();
      // oxlint-disable-next-line no-await-in-loop -- one control has focus at a time.
      await userEvent.keyboard("{Enter} ");
    }
    expect(run).not.toHaveBeenCalled();
  });

  test("runs while focus is on the page or on a row that is no control", async () => {
    const run = vi.fn<(keys: string) => void>();
    render(page(run, <div tabIndex={-1} data-testid="row" />));
    await userEvent.keyboard("{Enter}");
    screen.getByTestId("row").focus();
    await userEvent.keyboard(" ");
    expect(run.mock.calls).toStrictEqual([["enter"], ["space"]]);
  });
});

describe("a shortcut declared inside a popover", () => {
  test("runs while the popover is open, and the page's waits", async () => {
    const pageRun = vi.fn<() => void>();
    const popoverRun = vi.fn<() => void>();
    render(
      <ShortcutProvider>
        <Shortcut keys="a" run={pageRun} />
        <Popover defaultOpen>
          <PopoverTrigger>Columns</PopoverTrigger>
          <PopoverContent>
            <Shortcut keys="a" run={popoverRun} />
          </PopoverContent>
        </Popover>
      </ShortcutProvider>,
    );
    await screen.findByRole("dialog");
    await userEvent.keyboard("a");
    expect(popoverRun).toHaveBeenCalledOnce();
    expect(pageRun).not.toHaveBeenCalled();
  });
});
