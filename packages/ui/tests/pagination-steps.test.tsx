// @vitest-environment happy-dom
/* Previous and Next with no address: a button, for pages the page holds, whether or not the page gives it an `onClick`
 * while disabled, so the focus stays on it at the last page. Their look and the links' Tab order are tested in the
 * gallery, in a browser. */

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test } from "vite-plus/test";

import { PaginationNext, PaginationPrevious } from "#index.ts";

/** A handler that does nothing: the test never needs what it is told. */
function ignore(): void {
  // Nothing to record.
}

afterEach(() => {
  cleanup();
});

describe("a step with no address", () => {
  test("is a button that keeps its stop for Tab while disabled, its onClick dropped by the page", () => {
    render(<PaginationNext disabled />);
    const next = screen.getByRole("button", { name: "Go to next page" });
    expect(next.tagName).toBe("BUTTON");
    expect(next.getAttribute("aria-disabled")).toBe("true");
    expect(next.tabIndex).toBe(0);
  });

  test("is a button with its onClick, as before", () => {
    render(<PaginationPrevious onClick={ignore} />);
    const previous = screen.getByRole("button", { name: "Go to previous page" });
    expect(previous.hasAttribute("aria-disabled")).toBe(false);
  });

  test("is a link that drops its address while disabled, given one", () => {
    render(<PaginationNext href="?page=3" disabled />);
    const next = screen.getByRole("link", { name: "Go to next page" });
    expect(next.hasAttribute("href")).toBe(false);
    expect(next.getAttribute("aria-disabled")).toBe("true");
  });
});
