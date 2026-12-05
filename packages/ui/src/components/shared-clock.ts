/* One clock for every shown age on the page, written again each half minute: a page of twenty QueryStates sets one
 * interval rather than twenty, and their ages move in the same render. It runs only while something shows an age, and
 * an age shown for the first time reads the time as it mounts, as each QueryState's own clock did, so a page opened
 * between the clock's ticks shows no age older than its data. */

import { useMemo, useSyncExternalStore } from "react";

/** How often a shown age is written again. */
const tickMs = 30_000;

/** What a stopped clock reads: earlier than any mount, which an age then shows. */
const stopped = Temporal.Instant.fromEpochMilliseconds(0);

/** The clock's time at its last tick, the interval while anything listens, and what listens. */
const clock: {
  now: Temporal.Instant;
  timer: ReturnType<typeof setInterval> | undefined;
  readonly listeners: Set<() => void>;
} = { listeners: new Set(), now: stopped, timer: undefined };

/** Now. */
function readNow(): Temporal.Instant {
  return Temporal.Now.instant();
}

/** Listens to the clock, starting it for the first listener and stopping it after the last. */
function subscribeClock(listener: () => void): () => void {
  clock.listeners.add(listener);
  clock.timer ??= setInterval(() => {
    clock.now = readNow();
    for (const each of clock.listeners) {
      each();
    }
  }, tickMs);
  return () => {
    clock.listeners.delete(listener);
    if (clock.listeners.size === 0) {
      clearInterval(clock.timer);
      clock.timer = undefined;
      clock.now = stopped;
    }
  };
}

/** The clock's time at its last tick, or `stopped`. */
function clockNow(): Temporal.Instant {
  return clock.now;
}

/** Now, as the caller mounted, then written again every half minute from the page's one clock. */
function useSharedNow(): Temporal.Instant {
  const mounted = useMemo(() => readNow(), []);
  const ticked = useSyncExternalStore(subscribeClock, clockNow, clockNow);
  return Temporal.Instant.compare(ticked, mounted) > 0 ? ticked : mounted;
}

export { useSharedNow };
