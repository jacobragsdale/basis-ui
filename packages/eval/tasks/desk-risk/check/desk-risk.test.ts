/* The desks' exposure by desk and by sector, from a two-sentence request that names no page, layout or component: a
 * page reached from the sidebar shows the figures of two named cells, Rates in Treasuries and Credit in corporates,
 * as the sums of the base app's 1,000 positions, by market value or by face, in whatever precision it shows them;
 * and from the Rates Treasury figure a user reaches the 67 positions behind it, by a link, a button, the cell itself,
 * Enter on the cell of a grid, or a double click on a pivot's value. The check reads figures from tables in the page
 * and from parallax's canvas grids through what they give screen readers, the focused cell, moving it by keyboard,
 * and finds the positions by their count: a grid's row count, a table's rows, or words such as "67 positions". */

import { renderApp, screen, userEvent, waitFor, within } from "@basis/ui/testing";
import { http, HttpResponse } from "msw";
import { afterAll, describe, expect, test } from "vite-plus/test";

import fixture from "../../fixtures/positions.json";
import { routeTree } from "#routes.ts";

import { checkApi } from "./check-helpers.ts";

const engine = { timeout: 30_000 };

const stream = Uint8Array.from(atob(fixture.response.body_base64), (character) =>
  character.charCodeAt(0),
);

const api = await checkApi(
  http.get("*/positions", () =>
    HttpResponse.arrayBuffer(stream.buffer, {
      headers: { "content-type": "application/vnd.apache.arrow.stream" },
    }),
  ),
);

afterAll(async () => {
  await api.close();
});

/* The fixture's positions, made again as scripts/positions.ts makes them, from the same seed: a check cannot read
 * Arrow itself. Their total market value is checked against the one the positions task's check names. */

const desks = ["Rates", "Credit", "Munis", "Agency"] as const;
const bonds = [
  "Treasury",
  "Treasury",
  "Agency",
  "Agency",
  "Corporate",
  "Corporate",
  "Corporate",
  "Municipal",
  "Municipal",
] as const;
const sectors = ["Treasury", "Agency", "Corporate", "Municipal"] as const;

interface Position {
  readonly desk: string;
  readonly sector: string;
  readonly face: number;
  readonly marketValue: number;
}

function fixturePositions(): readonly Position[] {
  let state = 20_261_204;
  const draw = (): number => {
    state = (state * 48_271) % 2_147_483_647;
    return state / 2_147_483_647;
  };
  const pick = <TItem>(items: readonly TItem[]): TItem =>
    items[Math.floor(draw() * items.length)] as TItem;
  return Array.from({ length: 1000 }, () => {
    const sector = pick(bonds);
    const face = (1 + Math.floor(draw() * 50)) * 1_000_000;
    const price = 90 + Math.floor(draw() * 640) / 32;
    draw();
    return { desk: pick(desks), face, marketValue: (face * price) / 100, sector };
  });
}

const positions = fixturePositions();
const totalMarketValue = positions.reduce((sum, position) => sum + position.marketValue, 0);
if (totalMarketValue !== 25_600_984_687.5) {
  throw new Error(
    `The check's positions are not the fixture's: they total ${String(totalMarketValue)}.`,
  );
}

interface Figure {
  readonly count: number;
  readonly face: number;
  readonly marketValue: number;
}

function figureOf(where: (position: Position) => boolean): Figure {
  const held = positions.filter(where);
  return {
    count: held.length,
    face: held.reduce((sum, position) => sum + position.face, 0),
    marketValue: held.reduce((sum, position) => sum + position.marketValue, 0),
  };
}

const named = [
  { desk: "Rates", sector: "Treasury" },
  { desk: "Credit", sector: "Corporate" },
] as const;

/* Reading amounts as a page shows them: `$1,830,202,187.50`, `1,830,202,188`, `$1.83B`, `1,830.2M` or `1.8bn`. An
 * amount matches a figure when it is within one unit of its last digit, which rounding or cutting it off leaves. */

const scales: Readonly<Record<string, number>> = {
  B: 1e9,
  BN: 1e9,
  K: 1e3,
  M: 1e6,
  MM: 1e6,
  T: 1e12,
};

interface Amount {
  readonly value: number;
  readonly unit: number;
}

function amountsIn(text: string): readonly Amount[] {
  const said = /\$?\s*(\d[\d,]*)(?:\.(\d+))?\s*(bn|mm|[kmbt])?(?![a-z\d])/giu;
  return [...text.matchAll(said)].map((match) => {
    const scale = scales[(match[3] ?? "").toUpperCase()] ?? 1;
    const decimals = match[2] ?? "";
    const value = Number(`${(match[1] ?? "").replaceAll(",", "")}.${decimals}0`) * scale;
    return { unit: scale / 10 ** decimals.length, value };
  });
}

function matches(text: string, figure: Figure): boolean {
  return amountsIn(text).some(({ unit, value }) =>
    [figure.marketValue, figure.face].some((truth) => Math.abs(value - truth) <= unit),
  );
}

/* What a page shows in tables, read as rows of cells, each under its column's title: a DOM table's cells under its
 * column headers, and a canvas grid's cells as it says them, "title: text", read by moving its focus by keyboard. */

interface Cell {
  readonly title: string;
  readonly text: string;
  /** Opens what the cell leads to: a click on its link or button, or Enter on a grid's cell. */
  readonly element?: HTMLElement;
  readonly at?: { readonly grid: HTMLElement; readonly row: number; readonly column: number };
}

type Row = readonly Cell[];

const tidy = (text: string | null | undefined): string =>
  (text ?? "").replaceAll(/\s+/gu, " ").trim();

function domTables(): readonly (readonly Row[])[] {
  const tables = [
    ...document.querySelectorAll<HTMLElement>("table, [role=table], [role=grid], [role=treegrid]"),
  ];
  return tables
    .filter((table) => table.querySelector("canvas") === null)
    .map((table) => {
      const rows = within(table).queryAllByRole("row");
      const header = rows.find((row) => within(row).queryAllByRole("columnheader").length > 0);
      const titles =
        header === undefined ? [] : [...header.children].map((cell) => tidy(cell.textContent));
      return rows
        .filter((row) => row !== header)
        .map((row) =>
          [...row.children].map((cell, index) => ({
            element: cell as HTMLElement,
            text: tidy(cell.textContent),
            title: titles[index] ?? "",
          })),
        );
    });
}

/** The cell a canvas grid says it has focused: its id and what it says, once its rows have loaded. */
function focused(grid: HTMLElement): { readonly id: string; readonly text: string } | null {
  const id = grid.getAttribute("aria-activedescendant") ?? "";
  const text = tidy(id === "" ? "" : document.getElementById(id)?.textContent);
  return id === "" || text === "" || text.startsWith("Loading") ? null : { id, text };
}

/** Presses `keys` on `grid`, and the cell it then focuses, or null when the focus stays where it was. */
async function move(
  grid: HTMLElement,
  keys: string,
  timeout = 1500,
): Promise<{ readonly id: string; readonly text: string } | null> {
  const user = userEvent.setup();
  const before = focused(grid)?.id;
  await user.keyboard(keys);
  try {
    return await waitFor(
      () => {
        const now = focused(grid);
        if (now === null || now.id === before) {
          throw new Error("The focus has not moved.");
        }
        return now;
      },
      { timeout },
    );
  } catch {
    return null;
  }
}

const maxRows = 60;
const maxColumns = 30;
/** How long one read of a canvas grid may take, cell by cell by keyboard: a grid of 1,000 positions is read only as
 * far as this allows, so a page that also shows its figures elsewhere is not timed out reading it. */
const canvasReadTime = 15_000;

/** A canvas grid's rows, read cell by cell from the top left, as far as `maxRows` and `maxColumns`, and as long as
 * `canvasReadTime`: none when its rows have not loaded. */
async function canvasTable(grid: HTMLElement): Promise<readonly Row[]> {
  const until = Date.now() + canvasReadTime;
  grid.focus();
  if ((await move(grid, "{Control>}{Home}{/Control}", 3000)) === null && focused(grid) === null) {
    return [];
  }
  const rowCount = Math.min(Number(grid.getAttribute("aria-rowcount") ?? maxRows), maxRows);
  const columnCount = Math.min(
    Number(grid.getAttribute("aria-colcount") ?? maxColumns) + 1,
    maxColumns,
  );
  const rows: Row[] = [];
  for (let row = 0; row < rowCount && Date.now() < until; row += 1) {
    await move(grid, "{Home}", 300);
    const cells: Cell[] = [];
    let said = focused(grid);
    for (let column = 0; said !== null && column < columnCount; column += 1) {
      const [title, ...text] = said.text.split(": ");
      cells.push(
        text.length === 0
          ? { at: { column, grid, row }, text: said.text, title: "" }
          : { at: { column, grid, row }, text: text.join(": "), title: title ?? "" },
      );
      said =
        column + 1 < columnCount && Date.now() < until ? await move(grid, "{ArrowRight}") : null;
    }
    rows.push(cells);
    if (row + 1 < rowCount && (await move(grid, "{ArrowDown}")) === null) {
      break;
    }
  }
  return rows;
}

/** The canvas grids the page shows, read by keyboard, the one with the fewest rows first, as a pivot of figures
 * usually has fewer than a grid of positions. */
async function canvasTables(): Promise<readonly (readonly Row[])[]> {
  const grids = [...document.querySelectorAll<HTMLElement>("[role=grid]")]
    .filter((grid) => grid.querySelector("canvas") !== null)
    .toSorted(
      (one, other) =>
        Number(one.getAttribute("aria-rowcount") ?? maxRows) -
        Number(other.getAttribute("aria-rowcount") ?? maxRows),
    );
  const canvases: (readonly Row[])[] = [];
  for (const grid of grids) {
    canvases.push(await canvasTable(grid));
  }
  return canvases;
}

/** Whether `text` names `name` as a label does: `Rates`, `Rates (254)`, `desk: Rates`, but not `Ratesheet`. */
function labels(text: string, name: string): boolean {
  return new RegExp(`(?:^|: |> |/ )${name}(?: \\(\\d[\\d,]*\\))?$`, "u").test(text);
}

/** The cells that hold desk's figure in sector, in one table read as rows: under the sector's column in the desk's
 * row, or the desk's in the sector's row, or any cell of a row that names both, or of a sector's row under the desk's
 * row in a tree of groups. */
function cellsFor(rows: readonly Row[], desk: string, sector: string): readonly Cell[] {
  const titled = (name: string): boolean =>
    rows.some((row) => row.some((cell) => cell.title.includes(name)));
  const labelOf = (row: Row): string => row[0]?.text ?? "";
  if (titled(sector) && !titled(desk)) {
    return rows
      .filter((row) => labels(labelOf(row), desk))
      .flatMap((row) => row.filter((cell) => cell.title.includes(sector)));
  }
  if (titled(desk) && !titled(sector)) {
    return rows
      .filter((row) => labels(labelOf(row), sector))
      .flatMap((row) => row.filter((cell) => cell.title.includes(desk)));
  }
  const both = rows.filter(
    (row) =>
      row.some((cell) => labels(cell.text, desk)) && row.some((cell) => labels(cell.text, sector)),
  );
  if (both.length > 0) {
    return both.flat();
  }
  let under = "";
  return rows.flatMap((row) => {
    const label = labelOf(row);
    const desksNamed = desks.filter((each) => each !== "Agency" || under === "");
    under = desksNamed.find((each) => labels(label, each)) ?? under;
    return under === desk && labels(label, sector) ? row.slice(1) : [];
  });
}

/** The cell that shows desk's figure in sector, as `figure` holds it, in any table the page shows. */
function figureCell(
  tables: readonly (readonly Row[])[],
  desk: string,
  sector: string,
  figure: Figure,
): Cell | undefined {
  return tables
    .flatMap((rows) => cellsFor(rows, desk, sector))
    .find((cell) => matches(cell.text, figure));
}

/** Where a page that lays out its figures outside a table shows desk's in sector: the smallest element that names
 * the sector inside the largest that names the desk and no other desk. */
function figureElsewhere(desk: string, sector: string, figure: Figure): HTMLElement | undefined {
  const others = desks.filter((each) => each !== desk && !sectors.includes(each as never));
  const holders = [...document.querySelectorAll<HTMLElement>("main *")].filter((element) => {
    const text = tidy(element.textContent);
    return (
      new RegExp(`\\b${desk}\\b`, "u").test(text) && !others.some((other) => text.includes(other))
    );
  });
  const outermost = holders.filter(
    (element) => !holders.some((other) => other !== element && other.contains(element)),
  );
  return outermost
    .flatMap((holder) =>
      [...holder.querySelectorAll<HTMLElement>("*")].filter((element) => {
        const text = tidy(element.textContent);
        return text.includes(sector) && matches(text.replace(sector, " "), figure);
      }),
    )
    .find(
      (element) =>
        ![...element.children].some(
          (child) =>
            tidy(child.textContent).includes(sector) && matches(tidy(child.textContent), figure),
        ),
    );
}

/* Finding the positions behind a figure: counts the page newly shows, in elements that were not there before. */

/** Each count of rows the page newly shows, with where it shows it. */
function countsShown(before: WeakSet<Element>): ReadonlyMap<number, string> {
  const counts = new Map<number, string>();
  const said =
    /(\d[\d,]*)\s+(?:positions?|rows?|results?|holdings?|records?)\b|\bof\s+(\d[\d,]*)\b|\((\d[\d,]*)\)\s*$/giu;
  for (const element of document.body.querySelectorAll<HTMLElement>("*")) {
    if (before.has(element)) {
      continue;
    }
    const name = element.getAttribute("aria-label") ?? element.tagName.toLowerCase();
    const rowCount =
      element.getAttribute("role") === "grid" ? element.getAttribute("aria-rowcount") : null;
    if (rowCount !== null) {
      counts.set(Number(rowCount), `the grid ${name}, of ${rowCount} rows`);
    }
    if (element.matches("table, [role=table]")) {
      const rows = within(element)
        .queryAllByRole("row")
        .filter((row) => within(row).queryAllByRole("columnheader").length === 0);
      counts.set(rows.length, `the table ${name}, of ${String(rows.length)} rows`);
    }
    if (
      element.children.length === 0 ||
      element.matches("p, li, span, div, h1, h2, h3, output, [role=status]")
    ) {
      const text = tidy(element.textContent);
      for (const match of text.matchAll(said)) {
        counts.set(
          Number((match[1] ?? match[2] ?? match[3] ?? "").replaceAll(",", "")),
          `the words "${text.slice(0, 80)}"`,
        );
      }
    }
  }
  return counts;
}

function everyElement(): WeakSet<Element> {
  return new WeakSet(document.body.querySelectorAll("*"));
}

/** Where the page newly shows one of the counts `wanted`, waiting as long as `timeout`; null when it does not. */
async function shows(
  before: WeakSet<Element>,
  wanted: ReadonlySet<number>,
  timeout: number,
): Promise<string | null> {
  try {
    return await waitFor(
      () => {
        const counts = countsShown(before);
        const found = [...wanted].find((count) => counts.has(count));
        if (found === undefined) {
          throw new Error("No count of positions is shown.");
        }
        return counts.get(found) ?? "";
      },
      { timeout },
    );
  } catch {
    return null;
  }
}

/** What the check tried on the way to the positions behind a figure, said when it does not reach them. */
const tried: string[] = [];

/** The counts the page newly shows since `before`, as words for a failure. */
function countsSaid(before: WeakSet<Element>): string {
  const counts = [...countsShown(before).entries()].map(
    ([count, where]) => `${String(count)} in ${where}`,
  );
  return counts.length === 0 ? "no count" : counts.slice(0, 6).join("; ");
}

/** Opens what a DOM cell leads to: its link or button, else a click on it, else a double click. */
async function followElement(
  cell: HTMLElement,
  wanted: ReadonlySet<number>,
): Promise<string | null> {
  const user = userEvent.setup();
  const control =
    within(cell).queryAllByRole("link")[0] ?? within(cell).queryAllByRole("button")[0];
  const attempts = [
    async (): Promise<void> => user.click(control ?? cell),
    async (): Promise<void> => user.dblClick(cell),
  ];
  for (const [index, attempt] of attempts.entries()) {
    const before = everyElement();
    await attempt();
    const shown = await shows(before, wanted, engine.timeout);
    if (shown !== null) {
      return shown;
    }
    tried.push(
      `${index === 0 ? "a click on" : "a double click on"} the figure showed ${countsSaid(before)}`,
    );
  }
  return null;
}

/** How long the check presses points of a grid's canvas to find where it draws a cell. */
const pointingTime = 20_000;

async function frames(count: number): Promise<void> {
  for (let frame = 0; frame < count; frame += 1) {
    await new Promise((resolve) => {
      requestAnimationFrame(resolve);
    });
  }
}

/** The row and column a canvas grid's focused cell has, as the element it gives screen readers holds them. */
function focusedAt(grid: HTMLElement): string | null {
  const id = grid.getAttribute("aria-activedescendant") ?? "";
  const cell = id === "" ? null : document.getElementById(id);
  if (cell === null) {
    return null;
  }
  const row = cell.closest("[role=row]")?.getAttribute("aria-rowindex") ?? "";
  return `${row} ${cell.getAttribute("aria-colindex") ?? ""}`;
}

/** Presses the canvas at a point and lets go without a click, as a pointer the browser cancels: a cell pressed takes
 * the focus, and a header pressed so is not sorted. The grid captures the pointer it is pressed with, which the
 * browser refuses for a pointer of a made-up event, so the canvas takes no capture while it is pressed. Then waits a
 * few frames for the focused cell to change from `before`. */
async function press(
  grid: HTMLElement,
  canvas: HTMLCanvasElement,
  at: { readonly x: number; readonly y: number; readonly before: string | null },
): Promise<string | null> {
  const pointer = { bubbles: true, clientX: at.x, clientY: at.y, isPrimary: true, pointerId: 1 };
  Object.defineProperty(canvas, "setPointerCapture", {
    configurable: true,
    value: () => undefined,
  });
  try {
    canvas.dispatchEvent(new PointerEvent("pointerdown", { ...pointer, button: 0, buttons: 1 }));
    canvas.dispatchEvent(new PointerEvent("pointercancel", pointer));
  } finally {
    Reflect.deleteProperty(canvas, "setPointerCapture");
  }
  for (let frame = 0; frame < 4 && focusedAt(grid) === at.before; frame += 1) {
    await frames(1);
  }
  return focusedAt(grid);
}

/** How far down a grid's canvas the check looks for a cell. */
const pointingDepth = 1500;

/** How far apart the points the check presses are, down a column and along a row: less than a row's height and a
 * column's width, so no cell is stepped over. */
const rowStep = 6;
const columnStep = 8;

/** Where the canvas draws the grid's focused cell: the focus is moved off it, then points are pressed, down from the
 * top of the canvas to find its row and along that row to find its column, until the cell is focused again. Null
 * when no point focuses it in `pointingTime`. */
async function pointOfFocus(
  grid: HTMLElement,
  canvas: HTMLCanvasElement,
): Promise<{ readonly x: number; readonly y: number } | null> {
  const target = focusedAt(grid);
  if (target === null) {
    tried.push("the grid gave its focused cell no row and column");
    return null;
  }
  const [row] = target.split(" ");
  if ((await move(grid, "{ArrowUp}")) === null) {
    await move(grid, "{ArrowDown}");
  }
  const box = canvas.getBoundingClientRect();
  const until = Date.now() + pointingTime;
  let focus = focusedAt(grid);
  const seen = new Set<string>();
  // A grid in a page without its stylesheet, as a check's, can grow its canvas far past its rows, which are drawn
  // from its top, so the rows are looked for down from the top.
  const bottom = Math.min(box.bottom, box.top + pointingDepth);
  // A point a step past the first that focuses the target, down and across, as the scan comes to the cell from above
  // and from the left, rather than at its edge, where a double click may land on the row or the column before it.
  const inside = async (
    first: { readonly x: number; readonly y: number },
    further: { readonly x: number; readonly y: number },
    holds: (focused: string | null) => boolean,
  ): Promise<{ readonly x: number; readonly y: number }> => {
    focus = await press(grid, canvas, { before: focus, ...further });
    return holds(focus) ? further : first;
  };
  for (const across of [0.6, 0.3, 0.9]) {
    const x0 = box.left + box.width * across;
    for (let y = box.top + 2; y < bottom && Date.now() < until; y += rowStep) {
      focus = await press(grid, canvas, { before: focus, x: x0, y });
      seen.add(focus ?? "none");
      if (focus?.split(" ")[0] === row) {
        const inRow = await inside(
          { x: x0, y },
          { x: x0, y: y + rowStep },
          (now) => now?.split(" ")[0] === row,
        );
        for (let x = box.left + 4; x < box.right && Date.now() < until; x += columnStep) {
          focus = await press(grid, canvas, { before: focus, x, y: inRow.y });
          if (focus === target) {
            return inside(
              { x, y: inRow.y },
              { x: x + columnStep, y: inRow.y },
              (now) => now === target,
            );
          }
        }
      }
    }
  }
  tried.push(
    `pressing the grid's canvas never focused its cell ${target} (row, column), only ${[...seen].slice(0, 12).join("; ")}`,
  );
  return null;
}

/** Enter on a canvas grid's cell, as a grid's row and a pivot's value open what is behind them; else a double click
 * where the canvas draws that cell, as a pivot opens the rows behind a value at ad2f44f. Only the named cell's count
 * counts. */
async function followGridCell(
  at: NonNullable<Cell["at"]>,
  wanted: ReadonlySet<number>,
): Promise<string | null> {
  const { grid, row, column } = at;
  grid.focus();
  await move(grid, "{Control>}{Home}{/Control}");
  for (let step = 0; step < row; step += 1) {
    await move(grid, "{ArrowDown}");
  }
  await move(grid, "{Home}");
  for (let step = 0; step < column; step += 1) {
    await move(grid, "{ArrowRight}");
  }
  const before = everyElement();
  await userEvent.setup().keyboard("{Enter}");
  const entered = await shows(before, wanted, 5000);
  const canvas = grid.querySelector("canvas");
  if (entered !== null || canvas === null) {
    return entered === null ? null : `Enter on the grid's cell shows ${entered}`;
  }
  tried.push(`Enter on the grid's cell ${focusedAt(grid) ?? "?"} showed ${countsSaid(before)}`);
  const point = await pointOfFocus(grid, canvas);
  if (point === null) {
    return null;
  }
  const near = everyElement();
  const options = { bubbles: true, clientX: point.x, clientY: point.y, detail: 2 };
  canvas.dispatchEvent(new MouseEvent("dblclick", options));
  const shown = await shows(near, wanted, engine.timeout);
  if (shown === null) {
    tried.push(
      `a double click on the cell at ${String(Math.round(point.x))}, ${String(Math.round(point.y))} showed ${countsSaid(near)}`,
    );
  }
  return shown === null ? null : `a double click on the grid's cell shows ${shown}`;
}

/** The figures of `figures` that no table of `tables` and no other element of the page shows. */
function missingFrom(
  tables: readonly (readonly Row[])[],
  figures: readonly { readonly desk: string; readonly sector: string; readonly figure: Figure }[],
): typeof figures {
  return figures.filter(
    ({ desk, sector, figure }) =>
      figureCell(tables, desk, sector, figure) === undefined &&
      figureElsewhere(desk, sector, figure) === undefined,
  );
}

/** How long the page may take to show its figures, its canvas grids read included. */
const figuresTime = 60_000;

/** The tables the page shows once it shows every figure of `figures`, or the check's failure when it does not in
 * time. Each look reads the DOM's tables and the page's other elements first, and only while a figure is still
 * missing the canvas grids, by keyboard and each for a time, so the looks are spaced. */
async function figuresShown(
  figures: readonly { readonly desk: string; readonly sector: string; readonly figure: Figure }[],
): Promise<readonly (readonly Row[])[]> {
  const deadline = Date.now() + figuresTime;
  for (;;) {
    const dom = domTables();
    if (missingFrom(dom, figures).length === 0) {
      return dom;
    }
    const tables = [...dom, ...(await canvasTables())];
    const missing = missingFrom(tables, figures);
    if (missing.length === 0) {
      return tables;
    }
    if (Date.now() > deadline) {
      const said = missing.map(
        ({ desk, sector, figure }) =>
          `${desk}'s ${sector} figure, ${String(figure.marketValue)} by market value or ${String(figure.face)} by face`,
      );
      throw new Error(`The page shows no ${said.join(", nor ")}.`);
    }
    await new Promise((resolve) => {
      setTimeout(resolve, 500);
    });
  }
}

/** Opens the page the sidebar lists that the base app does not. */
async function openNewPage(): Promise<void> {
  const user = userEvent.setup();
  const sidebar = await screen.findByRole("complementary", {}, engine);
  const links = within(sidebar)
    .queryAllByRole("link")
    .filter((link) => !/^\s*(?:home|bonds|desks)\s*$/iu.test(tidy(link.textContent)));
  const link =
    links.find((each) => /risk|exposure|sector/iu.test(tidy(each.textContent))) ?? links[0];
  if (link === undefined) {
    throw new Error("The sidebar lists no page besides the base app's.");
  }
  await user.click(link);
}

describe("the desks' exposure", () => {
  test("shows two named figures by desk and sector, and opens the positions behind one", async () => {
    renderApp(routeTree, "/");
    await openNewPage();
    const figures = named.map(({ desk, sector }) => ({
      desk,
      figure: figureOf((position) => position.desk === desk && position.sector === sector),
      sector,
    }));
    const tables = await figuresShown(figures);
    const [first] = figures;
    if (first === undefined) {
      throw new Error("No figure is named.");
    }
    const wanted = new Set([first.figure.count]);
    const cell = figureCell(tables, first.desk, first.sector, first.figure);
    const elsewhere = figureElsewhere(first.desk, first.sector, first.figure);
    const followed =
      cell?.at === undefined
        ? await followElement(cell?.element ?? elsewhere ?? document.body, wanted)
        : await followGridCell(cell.at, wanted);
    expect(
      followed,
      `the ${String(first.figure.count)} positions behind Rates' Treasury figure are shown (${tried.join("; ")})`,
    ).not.toBeNull();
  }, 180_000);
});
