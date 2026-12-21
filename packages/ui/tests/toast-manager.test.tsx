// @vitest-environment happy-dom
/* How long the app's toasts stay: errors until they are closed, however they came to be one, and toastUndo's until it
 * commits. */

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import { toast, Toaster, toastUndo } from "#index.ts";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date"] });
  // happy-dom has no reportError.
  vi.stubGlobal("reportError", vi.fn<(error: unknown) => void>());
  render(<Toaster />);
});

afterEach(() => {
  act(() => {
    toast.close();
  });
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** Lets `milliseconds` pass, and what they set off settle. */
async function pass(milliseconds: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(milliseconds);
  });
}

/** The titles of the toasts open, leaving out one that is closing. */
function open(): (string | null)[] {
  return [...document.querySelectorAll("[data-slot=toast]:not([data-ending-style])")].map(
    (shown) => shown.querySelector("[data-slot=toast-title]")?.textContent ?? null,
  );
}

describe("an error toast", () => {
  test("stays when toast.promise rejects, unless it sets a timeout", async () => {
    const failed = Promise.reject(new Error("The book is locked."));
    const loading = { title: "Saving" };
    const success = { title: "Saved" };
    await act(async () => {
      await Promise.allSettled([
        toast.promise(failed, { error: () => ({ title: "Not saved" }), loading, success }),
        toast.promise(failed, { error: { timeout: 1000, title: "Brief" }, loading, success }),
        toast.promise(Promise.resolve(), { error: "Not saved", loading, success }),
      ]);
    });
    expect(open()).toStrictEqual(["Saved", "Brief", "Not saved"]);
    await pass(60_000);
    expect(open()).toStrictEqual(["Not saved"]);
  });

  test("stays when toast.update makes it one, and closes once an update mends it", async () => {
    let id = "";
    act(() => {
      id = toast.add({ title: "Saving", type: "loading" });
      toast.update(id, { title: "Not saved", type: "error" });
    });
    await pass(60_000);
    expect(open()).toStrictEqual(["Not saved"]);
    act(() => {
      toast.update(id, () => ({ title: "Saved", type: "success" }));
    });
    expect(open()).toStrictEqual(["Saved"]);
    await pass(60_000);
    expect(open()).toStrictEqual([]);
  });
});

describe(toastUndo, () => {
  test("closes as it commits, even under the pointer, so no Undo shows that does nothing", async () => {
    const onCommit = vi.fn<() => void>();
    const onUndo = vi.fn<() => void>();
    act(() => {
      toastUndo({ onCommit, onUndo, title: "Deleted view Rates" });
    });
    fireEvent.mouseEnter(screen.getByRole("region", { name: "Notifications" }));
    await pass(4999);
    expect(open()).toStrictEqual(["Deleted view Rates"]);
    expect(onCommit).not.toHaveBeenCalled();
    await pass(1);
    expect(open()).toStrictEqual([]);
    expect(onCommit).toHaveBeenCalledOnce();
    expect(onUndo).not.toHaveBeenCalled();
  });

  test("undoes on Undo, and commits at once when closed", async () => {
    const onCommit = vi.fn<() => void>();
    const onUndo = vi.fn<() => void>();
    act(() => {
      toastUndo({ onCommit, onUndo, title: "Deleted view Rates" });
    });
    fireEvent.click(screen.getByText("Undo"));
    await pass(60_000);
    expect([onUndo.mock.calls.length, onCommit.mock.calls.length]).toStrictEqual([1, 0]);
    act(() => {
      toast.close(toastUndo({ onCommit, onUndo, title: "Deleted view Rates" }));
    });
    expect([onUndo.mock.calls.length, onCommit.mock.calls.length]).toStrictEqual([1, 1]);
  });
});
