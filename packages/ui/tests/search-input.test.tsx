// @vitest-environment happy-dom
/* SearchInput: its key, its clear button and Escape, with the text held by the page. */

import { useState } from "react";
import type { ReactElement } from "react";
import { expect, test, vi } from "vite-plus/test";

import { SearchInput } from "#components/search-input.tsx";
import type { SearchInputProps } from "#components/search-input.tsx";
import { ShortcutProvider } from "#components/shortcuts.tsx";
import { expectAccessible, render, screen, userEvent } from "#testing/index.ts";

function Search(
  props: Omit<SearchInputProps, "aria-label" | "onValueChange" | "value">,
): ReactElement {
  const [query, setQuery] = useState("gilt");
  return (
    <SearchInput aria-label="Search trades" value={query} onValueChange={setQuery} {...props} />
  );
}

const box = (): HTMLInputElement => screen.getByRole("searchbox", { name: "Search trades" });

test("its key focuses it with its text selected, and types into it once there", async () => {
  const { container } = render(
    <ShortcutProvider>
      <Search />
    </ShortcutProvider>,
  );
  await expectAccessible(container);
  await userEvent.keyboard("/");
  expect(document.activeElement).toBe(box());
  expect([box().value, box().selectionStart, box().selectionEnd]).toEqual(["gilt", 0, 4]);
  await userEvent.keyboard("a/b");
  expect(box().value).toBe("a/b");
});

test("its button clears it, keeps the focus and gives way to the key", async () => {
  render(
    <ShortcutProvider>
      <Search />
    </ShortcutProvider>,
  );
  expect(screen.queryByText("/")).toBeNull();
  await userEvent.click(screen.getByRole("button", { name: "Clear the search" }));
  expect(box().value).toBe("");
  expect(document.activeElement).toBe(box());
  expect(screen.queryByRole("button")).toBeNull();
  expect(screen.getByText("/").tagName).toBe("KBD");
});

test("Escape clears it first, and with nothing to clear is left to the page", async () => {
  const escaped = vi.fn<() => void>();
  render(
    // oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- stands in for the dialog the box is in.
    <div
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          escaped();
        }
      }}
    >
      <Search />
    </div>,
  );
  await userEvent.type(box(), "{Escape}");
  expect(box().value).toBe("");
  expect(escaped).not.toHaveBeenCalled();
  await userEvent.keyboard("{Escape}");
  expect(escaped).toHaveBeenCalledOnce();
});

test("shows and takes no key when it has none, or when the app has no shortcuts", async () => {
  render(
    <>
      <Search />
      <ShortcutProvider>
        <SearchInput aria-label="Filter" focusKey={null} value="" onValueChange={() => undefined} />
      </ShortcutProvider>
    </>,
  );
  await userEvent.click(screen.getByRole("button", { name: "Clear the search" }));
  expect(screen.queryByText("/")).toBeNull();
  box().blur();
  await userEvent.keyboard("/");
  expect(document.activeElement).toBe(document.body);
});

test("a page's own key handler comes first, and may keep Escape", async () => {
  render(
    <Search
      onKeyDown={(event) => {
        event.preventDefault();
        event.currentTarget.blur();
      }}
    />,
  );
  await userEvent.type(box(), "{Escape}");
  expect(box().value).toBe("gilt");
  expect(document.activeElement).toBe(document.body);
});
