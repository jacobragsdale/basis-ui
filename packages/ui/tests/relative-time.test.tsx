// @vitest-environment happy-dom
/* How long ago a time was: its words at each size, its short form, the exact time on hover, and the page's one clock. */

import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test";

import { relativeTime } from "#components/relative-time-text.ts";
import { RelativeTime } from "#components/relative-time.tsx";

const now = Temporal.Instant.from("2026-11-06T14:30:00Z");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "Date"] });
  vi.setSystemTime(now.epochMilliseconds);
  vi.spyOn(Temporal.Now, "instant").mockImplementation(() =>
    Temporal.Instant.fromEpochMilliseconds(Date.now()),
  );
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test.each([
  [0, "just now", "now"],
  [44, "just now", "now"],
  [45, "1 minute ago", "1m"],
  [5 * 60, "5 minutes ago", "5m"],
  [3599, "1 hour ago", "1h"],
  [90 * 60, "2 hours ago", "2h"],
  [86_399, "1 day ago", "1d"],
  [3 * 86_400, "3 days ago", "3d"],
  [-5 * 60, "5 minutes from now", "in 5m"],
])("an age of %d s reads %j, and %j in short", (seconds, long, short) => {
  const instant = now.subtract({ seconds });
  expect([
    relativeTime(instant, { now }),
    relativeTime(instant, { now, short: true }),
  ]).toStrictEqual([long, short]);
});

test("is written again as the clock ticks, with the exact time on hover", () => {
  render(<RelativeTime value="2026-11-06T14:28:00Z" />);
  const time = screen.getByText("2 minutes ago");
  expect(time.title).toBe("2026-11-06 09:28:00 ET");
  expect(time.getAttribute("datetime")).toBe("2026-11-06T14:28:00Z");
  act(() => {
    vi.advanceTimersByTime(60_000);
  });
  expect(time.textContent).toBe("3 minutes ago");
});

test("shows no age for a missing or unreadable time, and says why", () => {
  const { container } = render(
    <>
      <RelativeTime value={null} />
      <RelativeTime value="yesterday" />
    </>,
  );
  const [missing, unreadable] = container.querySelectorAll("time");
  expect(missing?.title).toBe("");
  expect(unreadable?.textContent).toBe("—");
  expect(unreadable?.title).toContain('"yesterday" is not an ISO 8601 date or time');
});
