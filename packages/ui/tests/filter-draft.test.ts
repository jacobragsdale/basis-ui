// @vitest-environment happy-dom
/* A typed filter's draft: what the user types goes to the address once typing pauses, and a move of the address from
 * elsewhere before then, by Back, a chip's clear or a saved view, drops it rather than writing it over the move. The
 * bar in the address and history is tested in the gallery, in a browser. */

import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import { typingPause, useFilterDraft } from "#components/filter-draft.ts";

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

/** Whether two drafts of text are the same. */
function same(left: string, right: string): boolean {
  return left === right;
}

/** A text filter's draft over an address that holds `value`, recording each write. */
function draftOver(initial: string): {
  readonly result: { readonly current: ReturnType<typeof useFilterDraft<string>> };
  readonly rerender: (props: { readonly value: string }) => void;
  readonly writes: (readonly [string, boolean])[];
} {
  const writes: (readonly [string, boolean])[] = [];
  const commit = (draft: string, replace: boolean): boolean => {
    writes.push([draft, replace]);
    return true;
  };
  const { result, rerender } = renderHook(
    ({ value }: { readonly value: string }) => useFilterDraft({ commit, same, value }),
    { initialProps: { value: initial } },
  );
  return { rerender, result, writes };
}

describe(useFilterDraft, () => {
  test("writes what was typed once typing pauses", () => {
    const { result, writes } = draftOver("");
    act(() => {
      result.current.change("Atlas");
    });
    expect(writes).toStrictEqual([]);
    act(() => {
      vi.advanceTimersByTime(typingPause);
    });
    expect(writes).toStrictEqual([["Atlas", false]]);
  });

  test("drops what was typed when the address moves from elsewhere before typing pauses", () => {
    const { result, rerender, writes } = draftOver("Atlas");
    act(() => {
      result.current.change("Atlas Corp");
    });
    // A chip's clear, or Back, moves the address before the pause.
    rerender({ value: "" });
    expect(result.current.draft).toBe("");
    act(() => {
      vi.advanceTimersByTime(typingPause * 2);
    });
    expect(writes).toStrictEqual([]);
    expect(result.current.draft).toBe("");
  });

  test("writes what is typed after the move, as a history entry of its own", () => {
    const { result, rerender, writes } = draftOver("Atlas");
    act(() => {
      result.current.change("Atlas Corp");
    });
    rerender({ value: "Bravo" });
    act(() => {
      result.current.change("Bravo Ltd");
    });
    act(() => {
      vi.advanceTimersByTime(typingPause);
    });
    expect(writes).toStrictEqual([["Bravo Ltd", false]]);
  });
});
