/* The status bars' clock runs one timer for every bar that shows an age, and none while no bar does. */

import { afterEach, describe, expect, test, vi } from "vite-plus/test";

import { Clock } from "#grid/clock.ts";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe(Clock, () => {
  test("ticks one timer for every listener, and stops it after the last leaves", () => {
    vi.useFakeTimers({ now: 0 });
    const started = vi.spyOn(globalThis, "setInterval");
    const clock = new Clock();
    const [first, second] = [vi.fn<() => void>(), vi.fn<() => void>()];
    const leaveFirst = clock.subscribe(first);
    const leaveSecond = clock.subscribe(second);
    vi.advanceTimersByTime(30_000);
    expect([
      started.mock.calls.length,
      first.mock.calls.length,
      second.mock.calls.length,
    ]).toStrictEqual([1, 2, 2]);
    expect(clock.now()).toBe(30_000);
    vi.setSystemTime(31_000);
    const leaveThird = clock.subscribe(vi.fn<() => void>());
    expect(clock.now()).toBe(31_000);
    leaveThird();
    leaveFirst();
    leaveSecond();
    expect(vi.getTimerCount()).toBe(0);
  });

  test("tells the time afresh while stopped once it is a tick old, and the same time until then", () => {
    vi.useFakeTimers({ now: 0 });
    const clock = new Clock();
    vi.setSystemTime(10_000);
    expect(clock.now()).toBe(0);
    vi.setSystemTime(20_000);
    expect([clock.now(), clock.now()]).toStrictEqual([20_000, 20_000]);
    expect(vi.getTimerCount()).toBe(0);
  });
});
