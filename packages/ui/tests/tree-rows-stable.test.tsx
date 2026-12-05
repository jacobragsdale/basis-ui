// @vitest-environment happy-dom
/* A Tree's rows hold their props as the focus moves through it: the same row and the same handlers for a row the move
 * does not touch, so the memoized row is not rendered again, in a tree of hundreds of books. */

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createElement } from "react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";

import { Tree } from "#index.ts";

const seen = vi.hoisted(() => ({
  props: [] as { readonly value: string; readonly held: unknown[] }[],
}));

vi.mock(import("#components/tree-row.tsx"), async (importOriginal) => {
  const original = await importOriginal();
  const { Row: Original } = original;
  return {
    ...original,
    Row: function Row<TValue extends string>(
      props: Parameters<typeof Original<TValue>>[0],
    ): ReactElement {
      seen.props.push({
        held: [props.row, props.onChoose, props.onToggle, props.id],
        value: props.row.node.value,
      });
      return createElement(Original<TValue>, props);
    },
  };
});

afterEach(() => {
  cleanup();
  seen.props = [];
});

const books = [
  { label: "Rates", value: "rates", children: [{ label: "Treasuries", value: "ust" }] },
  { label: "Credit", value: "credit", children: [{ label: "High yield", value: "hy" }] },
  { label: "Munis", value: "munis" },
];

describe("a Tree's rows", () => {
  test("keep their row and handlers as the focus moves", () => {
    render(<Tree aria-label="Books" nodes={books} defaultExpanded={["rates"]} />);
    const tree = screen.getByRole("tree", { name: "Books" });
    const first = seen.props.findLast(({ value }) => value === "munis")?.held;
    fireEvent.keyDown(tree, { key: "ArrowDown" });
    const after = seen.props.findLast(({ value }) => value === "munis")?.held;
    expect(screen.getByRole("treeitem", { name: "Treasuries" }).tabIndex).toBe(0);
    expect(after).toHaveLength(4);
    expect(after?.every((prop, index) => prop === first?.[index])).toBe(true);
  });
});
