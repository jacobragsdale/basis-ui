// @vitest-environment happy-dom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vite-plus/test";
import { z } from "zod";

import { useFormDraft } from "#components/use-form-draft.ts";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  sessionStorage.clear();
});

const parse = z.object({ ticket: z.string() });
const values = { ticket: "latest" };

test("a new key reads its own draft, and restoring keeps a checkpoint until explicit discard", () => {
  for (const key of ["first", "second"]) {
    sessionStorage.setItem(key, JSON.stringify({ savedAt: 1, values: { ticket: key } }));
  }
  const { result, rerender } = renderHook(
    (key: string) => useFormDraft({ dirty: false, key, parse, values }),
    { initialProps: "first" },
  );
  rerender("second");
  act(() => {
    expect(result.current.restore()).toEqual({ ticket: "second" });
  });
  expect(result.current.hasDraft).toBe(false);
  expect(sessionStorage.getItem("second")).not.toBeNull();
  act(result.current.discard);
  expect(sessionStorage.getItem("second")).toBeNull();
  expect(sessionStorage.getItem("first")).not.toBeNull();
});

test("discard cancels the scheduled write but later edits are saved", () => {
  vi.useFakeTimers();
  const { result, rerender } = renderHook(
    (ticket: string) => useFormDraft({ dirty: true, key: "new", parse, values: { ticket } }),
    { initialProps: "old" },
  );
  act(result.current.discard);
  rerender("old");
  vi.runOnlyPendingTimers();
  expect(sessionStorage.getItem("new")).toBeNull();
  rerender("edited");
  vi.runOnlyPendingTimers();
  expect(sessionStorage.getItem("new")).toContain("edited");
});
