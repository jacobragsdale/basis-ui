// @vitest-environment happy-dom
/* QueryStates share one clock: a page of twenty shown ages sets one half-minute interval, not twenty, and stops it once
 * none is shown. */

import { act, cleanup, render } from "@testing-library/react";
import type { ReactElement } from "react";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";

import { QueryState } from "#index.ts";

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** A query whose data was fetched `seconds` ago. */
function fetchedAgo(seconds: number): Parameters<typeof QueryState<string[]>>[0]["query"] {
  return {
    data: ["912828C57"],
    dataUpdatedAt: Date.now() - seconds * 1000,
    error: null,
    isPending: false,
    refetch: (): undefined => undefined,
  };
}

/** A QueryState of data fetched 70 s ago. */
function shown(): ReactElement {
  return (
    <QueryState query={fetchedAgo(70)} staleAfter={{ minutes: 15 }}>
      {(cusips) => <p>{cusips.join(", ")}</p>}
    </QueryState>
  );
}

/** The ages shown, without the clock time beside each. */
function ages(): (string | null)[] {
  return [...document.querySelectorAll("[data-slot=query-state-age] time")].map(
    (time) => time.textContent.split(" · ")[0] ?? null,
  );
}

describe("the ages QueryStates show", () => {
  test("are kept by one interval for the page, which stops when none is shown", () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
    vi.spyOn(Temporal.Now, "instant").mockImplementation(() =>
      Temporal.Instant.fromEpochMilliseconds(Date.now()),
    );
    const started = vi.spyOn(globalThis, "setInterval");
    const stopped = vi.spyOn(globalThis, "clearInterval");
    const { unmount } = render(
      <>
        {Array.from({ length: 20 }, (_unused, index) => (
          <QueryState key={index} query={fetchedAgo(70)} staleAfter={{ minutes: 15 }}>
            {(cusips) => <p>{cusips.join(", ")}</p>}
          </QueryState>
        ))}
      </>,
    );
    expect(ages()).toStrictEqual(Array.from({ length: 20 }, () => "As of 1 minute ago"));
    expect(started).toHaveBeenCalledOnce();
    act(() => {
      vi.advanceTimersByTime(60_000);
    });
    expect(ages()).toStrictEqual(Array.from({ length: 20 }, () => "As of 2 minutes ago"));
    unmount();
    expect(stopped).toHaveBeenCalledOnce();
  });

  test("read the time as a QueryState first shows one, between the clock's ticks and while it stands still", () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
    vi.spyOn(Temporal.Now, "instant").mockImplementation(() =>
      Temporal.Instant.fromEpochMilliseconds(Date.now()),
    );
    const first = render(shown());
    vi.setSystemTime(Date.now() + 20_000);
    const second = render(shown());
    expect(ages()).toStrictEqual(["As of 1 minute ago", "As of 1 minute ago"]);
    first.unmount();
    second.unmount();
    vi.setSystemTime(Date.now() + 20_000);
    render(shown());
    expect(ages()).toStrictEqual(["As of 1 minute ago"]);
  });
});
