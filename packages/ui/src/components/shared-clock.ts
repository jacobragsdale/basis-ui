/* One clock for every shown age on the page, written again each half minute: a page of twenty QueryStates sets one
 * interval rather than twenty, and their ages move in the same render. It runs only while something shows an age. */

import { useSyncExternalStore } from "react";

/** How often a shown age is written again. */
const tickMs = 30_000;

/** The clock's time, when it was read, the interval while anything listens, and what listens. */
const clock: {
  now: Temporal.Instant;
  readAt: number;
  timer: ReturnType<typeof setInterval> | undefined;
  readonly listeners: Set<() => void>;
} = { listeners: new Set(), now: Temporal.Now.instant(), readAt: Date.now(), timer: undefined };

function readClock(): void {
  clock.now = Temporal.Now.instant();
  clock.readAt = Date.now();
}

/** Listens to the clock, starting it for the first listener and stopping it after the last. */
function subscribeClock(listener: () => void): () => void {
  clock.listeners.add(listener);
  clock.timer ??= setInterval(() => {
    readClock();
    for (const each of clock.listeners) {
      each();
    }
  }, tickMs);
  return () => {
    clock.listeners.delete(listener);
    if (clock.listeners.size === 0) {
      clearInterval(clock.timer);
      clock.timer = undefined;
    }
  };
}

/** The clock's time: the same between its ticks, and read again for the first listener after it has stood still. */
function clockNow(): Temporal.Instant {
  if (clock.timer === undefined && Date.now() - clock.readAt >= tickMs) {
    readClock();
  }
  return clock.now;
}

/** Now, written again every half minute, from the page's one clock. */
function useSharedNow(): Temporal.Instant {
  return useSyncExternalStore(subscribeClock, clockNow, clockNow);
}

export { useSharedNow };
