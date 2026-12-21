/* The grid's search box holds what is typed and sends it as the layout's search once typing pauses, since each search
 * runs in the engine and repaints the grid: at once on Enter, on clearing, on leaving the box and on its going away,
 * and it follows a search the layout gets from elsewhere. The pause runs on fake timers, so no test waits on the
 * clock. */

import "@basis/ui/styles.css";
import "@basis/parallax/styles.css";

import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import { userEvent } from "vite-plus/test/browser";
import type { Locator } from "vite-plus/test/browser";
import { render } from "vitest-browser-react";
import type { RenderResult } from "vitest-browser-react";
import type { ReactNode } from "react";

import { SearchBox } from "#grid/search-box.tsx";
import { searchPause } from "#grid/search-draft.ts";

/** The searches a box sent, in order. */
let sends: string[] = [];

function record(text: string): void {
  sends.push(text);
}

/** The box, showing the layout's search `text`. */
function box(text: string, onChange: (text: string) => void = record): ReactNode {
  return <SearchBox text={text} hint="Searches Fund, Desk" inputRef={null} onChange={onChange} />;
}

/** Renders the box with the layout's search `text`, and returns the screen and its input. */
async function renderBox(
  text = "",
): Promise<{ readonly screen: RenderResult; readonly input: Locator }> {
  const screen = await render(box(text));
  const input = screen.getByRole("searchbox", { name: "Search the grid" });
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  return { input, screen };
}

/** What the box shows. */
function shown(input: Locator): string {
  const element = input.element();
  return element instanceof HTMLInputElement ? element.value : "";
}

/** Types `text` a character at a time without waiting on the browser: `userEvent` waits between keys, and Vitest moves
 * the fake clock on while it does, so the pause would be part over before the test measured it. */
function typeAtOnce(input: Locator, text: string): void {
  const element = input.element();
  if (!(element instanceof HTMLInputElement)) {
    throw new TypeError("The search box is not an input.");
  }
  for (const character of text) {
    // The element's own setter, so that React sees the value change.
    Reflect.set(HTMLInputElement.prototype, "value", element.value + character, element);
    element.dispatchEvent(new InputEvent("input", { bubbles: true, data: character }));
  }
}

beforeEach(() => {
  sends = [];
});

afterEach(() => {
  vi.useRealTimers();
});

describe("the grid's search box", () => {
  test("holds the keystrokes and sends the search once typing pauses", async () => {
    const { input } = await renderBox();
    typeAtOnce(input, "boreal");
    expect(shown(input)).toBe("boreal");
    expect(sends).toStrictEqual([]);
    vi.advanceTimersByTime(searchPause - 1);
    expect(sends).toStrictEqual([]);
    vi.advanceTimersByTime(1);
    expect(sends).toStrictEqual(["boreal"]);
  });

  test("sends at once on Enter, and nothing more when the pause ends", async () => {
    const { input } = await renderBox();
    await userEvent.type(input, "bor{Enter}");
    expect(sends).toStrictEqual(["bor"]);
    vi.advanceTimersByTime(searchPause);
    expect(sends).toStrictEqual(["bor"]);
  });

  test("sends at once when the search is cleared, by its button, by Escape or by deleting the text", async () => {
    const { input, screen } = await renderBox("boreal");
    await screen.getByRole("button", { name: "Clear the search" }).click();
    expect(sends).toStrictEqual([""]);
    await screen.rerender(box("atlas"));
    await userEvent.type(input, "{Escape}");
    expect(sends).toStrictEqual(["", ""]);
    await screen.rerender(box("ab"));
    await userEvent.type(input, "{Backspace}{Backspace}");
    expect(sends).toStrictEqual(["", "", ""]);
  });

  test("sends what was typed when the box loses the focus", async () => {
    const { input } = await renderBox();
    await userEvent.type(input, "atl");
    await userEvent.tab();
    expect(sends).toStrictEqual(["atl"]);
  });

  test("sends what was typed when the box goes away", async () => {
    const { input, screen } = await renderBox();
    await userEvent.type(input, "atl");
    await screen.rerender(null);
    expect(sends).toStrictEqual(["atl"]);
  });

  test("follows a search the layout gets from elsewhere, dropping what was typed and not yet sent", async () => {
    const { input, screen } = await renderBox();
    await userEvent.type(input, "xyz");
    await screen.rerender(box("atlas"));
    expect(shown(input)).toBe("atlas");
    vi.advanceTimersByTime(searchPause);
    expect(sends).toStrictEqual([]);
  });

  test("keeps the keystrokes typed after a search went out when the layout hands that search back", async () => {
    const { input, screen } = await renderBox();
    await userEvent.type(input, "bor");
    vi.advanceTimersByTime(searchPause);
    await userEvent.type(input, "e");
    await screen.rerender(box("bor"));
    expect(shown(input)).toBe("bore");
    vi.advanceTimersByTime(searchPause);
    expect(sends).toStrictEqual(["bor", "bore"]);
  });

  test("sends through the newest render's callback, whose layout is the newest", async () => {
    const { input, screen } = await renderBox();
    const newest: string[] = [];
    await userEvent.type(input, "bor");
    await screen.rerender(
      box("", (text) => {
        newest.push(text);
      }),
    );
    vi.advanceTimersByTime(searchPause);
    expect(sends).toStrictEqual([]);
    expect(newest).toStrictEqual(["bor"]);
  });
});
