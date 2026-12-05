import "#styles.css";

import { applyPreferences } from "@basis/ui";
import type { Preferences } from "@basis/ui";
import { workbookFile } from "@basis/ui/testing";
import { afterAll, beforeAll, describe, expect, inject, test } from "vite-plus/test";
import { cdp, page, userEvent } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";

import { importCsv, importRows, importTable, qualcommTrades } from "#main-thread-data.ts";
import { frames, pause, topObserver } from "#main-thread-measure.ts";
import {
  CappedTable,
  FilteredTrades,
  PositionsImport,
  SortedMoneyTable,
} from "#main-thread-scenes.tsx";
import { BigBoard } from "#pages/data/board-big.tsx";
import { arrowDownTo, cross, dragParts, found, quiet } from "#pages/data/board-measure.ts";
import { dragEvent, ticketName } from "#pages/data/board-test-data.ts";
import { DialogExample } from "#pages/overlays-and-menus/dialogs.tsx";

/* The main thread's budget, with the CPU slowed four times through DevTools, as spike 0.3's proxy for a Citrix
 * desktop: what `DataTable` at its row cap, a dialog opening, a key in the table's filter, a change of mode over it,
 * an arrow key and a drag on a `Board` of 300 cards, a key, a checkbox and a page turn in 2,000 rows sorted by money,
 * a key in a `FilterBar` over them, and `FileImport`'s preview of 10,000 rows cost, as long animation frames, the
 * frames whose work took over 50 ms (main-thread-scenes.tsx has the pages). Each budget is the count of such frames and their longest, set from measurement on the build host, an 8-core
 * Ryzen 7 8745HS, alone and beside the rest of the gallery's suite, while other agents' builds and tests shared the
 * host: the dialog's on 2026-11-09 (step 6.2c), the table's on 2026-11-10 (step 6.7.3), at a load average of 2 to 5,
 * the board's on 2026-12-04 (step 9.4), the money table's, the FilterBar's and FileImport's on 2026-12-05. The counts held steady; the longest frames varied up to twice over, so their
 * budgets are about twice the worst seen. A change that adds frames, or makes one much longer, fails here. Step
 * 6.7.3's target was no frame over 200 ms: a key and a change of mode meet it alone, and the first render, which runs
 * the table's code for the first time, does not (PLAN.md, "Found while building").
 *
 * GitHub's runners are slower and shared: in CI the counts hold as they are, and the longest frame meets a ceiling of
 * `ciSlack` times its budget, which a host's run measures and CI only bounds. */

declare module "vite-plus/test" {
  interface ProvidedContext {
    /** Whether the tests run in CI: the gallery's config provides it. */
    readonly ci: boolean;
  }
}

/** How many times its budget a frame may take on a CI runner. */
const ciSlack = 4;
/** Each test's timeout: under the slowdown, a CI runner spent 39 s rendering the table at its cap before it paged. */
const slowTimeout = 120_000;

const slowdown = 4;

interface Cost {
  /** Long animation frames: frames whose work took over 50 ms. */
  readonly longFrames: number;
  /** The longest of them, in milliseconds, or 0. */
  readonly longest: number;
}

/** What `run` costs the main thread, as the long animation frames from its start to two frames after it ends. */
async function cost(run: () => Promise<void>): Promise<Cost> {
  const durations: number[] = [];
  const Observer = topObserver();
  const observer = new Observer((list) => {
    durations.push(...list.getEntries().map((entry) => entry.duration));
  });
  observer.observe({ type: "long-animation-frame" });
  await run();
  await frames(2);
  // The observer is told of a frame after it ends.
  await pause(100);
  durations.push(...observer.takeRecords().map((entry) => entry.duration));
  observer.disconnect();
  return { longFrames: durations.length, longest: Math.round(Math.max(0, ...durations)) };
}

/** Runs the test runner's own first render, query and key, so the first test measures the page and not the runner:
 * its locators and its keyboard run for the first time otherwise inside the frame measured. */
async function warmTheRunner(): Promise<void> {
  const screen = await render(<input aria-label="Warm" />);
  await userEvent.type(screen.getByRole("textbox", { name: "Warm" }), "a");
  await expect.element(screen.getByRole("textbox", { name: "Warm" })).toHaveValue("a");
  await screen.unmount();
}

const light: Preferences = {
  density: "comfortable",
  mode: "light",
  motion: "full",
  theme: "default",
};

/** `spent`, with each figure over its budget replaced by a line that names the figure and the budget, so a failure
 * says which budget it broke. */
function within(spent: Cost, budget: Cost): Record<keyof Cost, number | string> {
  const ceiling: Cost = inject("ci") ? { ...budget, longest: budget.longest * ciSlack } : budget;
  const shown = (name: keyof Cost): number | string =>
    spent[name] <= ceiling[name]
      ? spent[name]
      : `${String(spent[name])}, over its budget of ${String(ceiling[name])}`;
  return { longFrames: shown("longFrames"), longest: shown("longest") };
}

/* On a shared build agent a neighbour's work lands in a frame now and then: on 2026-12-05 one run in three gave the
 * drag, whose budget is no long frame, one of 122 ms. A budget of nothing has no slack to multiply, so there a test is
 * measured up to three times; a page that really costs a long frame costs it every time. */
const ciRetries = 2;

describe(
  "the main thread, with the CPU slowed four times",
  { retry: inject("ci") ? ciRetries : 0, timeout: slowTimeout },
  () => {
    beforeAll(async () => {
      await cdp().send("Emulation.setCPUThrottlingRate", { rate: slowdown });
    });
    afterAll(async () => {
      await cdp().send("Emulation.setCPUThrottlingRate", { rate: 1 });
      applyPreferences(document.documentElement, light, false);
    });

    test("DataTable at its row cap", async () => {
      await warmTheRunner();
      const spent = await cost(async () => {
        const screen = await render(<CappedTable />);
        await expect.element(screen.getByRole("table")).toBeVisible();
      });
      /* Measured: 1 or 2 long frames, the longest 267 to 346 ms alone and 505 to 563 ms beside the rest of the suite, as
       * React draws the first page of 50 rows and runs the table's code for the first time; later tables take 130 to
       * 180 ms. Before step 6.7.3 drew pages, it drew all 2,000 rows: 2 frames, the longest 3.9 to 8.3 s. */
      expect(within(spent, { longFrames: 3, longest: 1200 })).toStrictEqual(spent);
    });

    test("a dialog opening", async () => {
      const screen = await render(<DialogExample />);
      await frames(2);
      const spent = await cost(async () => {
        await userEvent.click(screen.getByRole("button", { name: "Edit position" }));
        await expect.element(page.getByRole("dialog", { name: "Edit position" })).toBeVisible();
        // The popup's fade, 100 ms, and a frame either side.
        await pause(200);
      });
      // Measured: 1 long frame, of 54 to 80 ms, the frame that mounts the dialog.
      expect(within(spent, { longFrames: 2, longest: 250 })).toStrictEqual(spent);
    });

    test("a key in the filter of the table at its row cap", async () => {
      const screen = await render(<CappedTable />);
      const filter = screen.getByRole("searchbox", { name: "Filter Positions" });
      await expect.element(filter).toBeVisible();
      await frames(2);
      const spent = await cost(async () => {
        await userEvent.type(filter, "a");
        // The table filters once typing pauses, 200 ms, and draws the rows the filter keeps.
        await expect.element(screen.getByText("Rows 1–50 of 1,502")).toBeVisible();
        await pause(300);
      });
      /* Measured: 1 or 2 long frames, the longest 96 to 159 ms alone and 206 to 213 ms beside the rest of the suite, the
       * frame that filters the 2,000 rows by the text their cells show and draws the page they leave. Before step 6.7.3,
       * every key drew every row again: 1.0 to 1.4 s a key. */
      expect(within(spent, { longFrames: 3, longest: 450 })).toStrictEqual(spent);
    });

    test("an arrow key on a board of 300 cards", async () => {
      const screen = await render(<BigBoard />);
      const ticket = (index: number): HTMLElement =>
        found(screen.getByRole("button", { exact: true, name: ticketName(index) }));
      const [first, second, third] = [ticket(0), ticket(5), ticket(10)];
      first.focus();
      // The first key after the board's first draw also pays for the layout that draw left for later, as any key would.
      await arrowDownTo(second);
      await quiet();
      const spent = await cost(async () => {
        await arrowDownTo(third);
      });
      /* Measured on 2026-12-04 (step 9.4), at a load average of 4 to 6: no long frame, alone and after the tables, since
       * the key draws the two cards whose focus changed. Before, every card drew again: 1 long frame of 143 to 188 ms
       * on a quiet board, and 4 frames, the longest 0.9 to 1.5 s, straight after its first draw. */
      expect(within(spent, { longFrames: 0, longest: 0 })).toStrictEqual(spent);
    });

    test("a drag over a cell's edge on a board of 300 cards", async () => {
      const screen = await render(<BigBoard />);
      const [card, first, second, third] = dragParts(screen);
      const data = new DataTransfer();
      dragEvent(card, "dragstart", { data });
      // As for a key, the first crossing after the board's first draw pays for what that draw left for later.
      dragEvent(first, "dragover", { data });
      await cross({ data, entered: second, left: first });
      await quiet();
      const spent = await cost(async () => {
        await cross({ data, entered: third, left: second });
      });
      /* Measured likewise: no long frame, and 1 to 5 ms of script, since the crossing draws the two cells it leaves and
       * enters and no card. Before, 1 long frame of 73 to 129 ms, 81 ms of it the crossing's own script. */
      expect(within(spent, { longFrames: 0, longest: 0 })).toStrictEqual(spent);
    });

    test("a filter key, a checkbox and a page turn in 2,000 trades sorted by their money columns", async () => {
      const screen = await render(<SortedMoneyTable />);
      const filter = screen.getByRole("searchbox", { name: "Filter Trades" });
      await expect.element(filter).toBeVisible();
      await frames(2);
      const keyed = await cost(async () => {
        await userEvent.type(filter, "q");
        await expect
          .element(screen.getByText(`Rows 1–50 of ${String(qualcommTrades)}`))
          .toBeVisible();
        await pause(300);
      });
      const checked = await cost(async () => {
        await screen
          .getByRole("checkbox", { name: /^Select T-/u })
          .first()
          .click();
        await expect
          .element(screen.getByText(`1 of ${String(qualcommTrades)} selected`))
          .toBeVisible();
        await pause(100);
      });
      const paged = await cost(async () => {
        await screen.getByRole("button", { name: "Next page" }).click();
        await expect
          .element(screen.getByText(`Rows 51–100 of ${String(qualcommTrades)}`))
          .toBeVisible();
        await pause(100);
      });
      /* Measured on 2026-12-05, seven runs alone at a load average of 5 to 13: the key, 1 long frame of 90 to 247 ms,
       * filtering and sorting again the trades by Face and Proceeds; the checkbox, none, or 1 of 57 to 92 ms; the page
       * turn, 1 of 93 to 217 ms. The worst of each came in the run at a load of 13. */
      expect(within(keyed, { longFrames: 2, longest: 500 })).toStrictEqual(keyed);
      expect(within(checked, { longFrames: 1, longest: 200 })).toStrictEqual(checked);
      expect(within(paged, { longFrames: 2, longest: 450 })).toStrictEqual(paged);
    });

    test("a key in a FilterBar over 2,000 trades that filterRows keeps", async () => {
      const screen = await render(<FilteredTrades />);
      const issuer = screen.getByRole("searchbox", { name: "Issuer" });
      await expect.element(issuer).toBeVisible();
      await frames(2);
      const spent = await cost(async () => {
        await userEvent.type(issuer, "q");
        await expect.element(screen.getByText(`${String(qualcommTrades)} results`)).toBeVisible();
        await pause(300);
      });
      /* Measured likewise: 1 long frame of 118 to 269 ms, filterRows building the issuer's test once and keeping the
       * trades, and the table drawing the page they leave. */
      expect(within(spent, { longFrames: 2, longest: 550 })).toStrictEqual(spent);
    });

    test("FileImport's preview of 10,000 positions, from CSV and from a workbook", async () => {
      const workbook = await workbookFile({ Positions: importTable }, { name: "positions.xlsx" });
      const screen = await render(<PositionsImport />);
      const input = screen.getByLabelText("CSV or Excel file");
      const importAll = screen.getByRole("button", {
        name: `Import ${importRows.toLocaleString("en-US")} rows`,
      });
      const fromCsv = await cost(async () => {
        await userEvent.upload(input, importCsv());
        await expect.element(importAll).toBeVisible();
      });
      await screen.getByRole("button", { name: "Choose another file" }).click();
      const fromWorkbook = await cost(async () => {
        await userEvent.upload(input, workbook);
        await expect.element(importAll).toBeVisible();
      });
      /* Measured likewise: the CSV, 3 long frames, the longest 119 to 237 ms, reading, checking and drawing the preview;
       * the workbook, 2, the longest 435 to 643 ms, unzipping and reading its one sheet's XML before checking it. Both
       * read on the main thread. */
      expect(within(fromCsv, { longFrames: 4, longest: 500 })).toStrictEqual(fromCsv);
      expect(within(fromWorkbook, { longFrames: 3, longest: 1300 })).toStrictEqual(fromWorkbook);
    });

    test("a change of mode, over the table at its row cap", async () => {
      const screen = await render(<CappedTable />);
      await expect.element(screen.getByRole("table")).toBeVisible();
      await frames(2);
      const spent = await cost(async () => {
        applyPreferences(document.documentElement, { ...light, mode: "dark" }, false);
        await frames(3);
      });
      /* Measured: 1 or 2 long frames, the longest 146 to 171 ms alone and 66 to 213 ms beside the rest of the suite,
       * restyling the page of 50 rows. Before step 6.7.3, 4 frames, the longest 3.1 to 4.1 s, restyling all 2,000. */
      expect(within(spent, { longFrames: 3, longest: 450 })).toStrictEqual(spent);
    });
  },
);
