/* One clock for every status bar that shows an age, such as "as of 09:30 · 5 min ago": it ticks every few seconds while
 * any of them shows one, and not at all while none does, so a page of grids with a date of their own wakes no timer. */

import { useSyncExternalStore } from "react";

/** How often an age is told again. */
const tickMs = 15_000;

/** The time now, told again every `tickMs` while anything listens. */
class Clock {
  readonly #listeners = new Set<() => void>();
  #timer: ReturnType<typeof setInterval> | null = null;
  #now = Date.now();

  /** Listens for the time, starting the clock for the first listener and stopping it after the last. The time is told
   * afresh for each listener, which React reads again once it listens, so a bar shows an age from the moment it shows. */
  public readonly subscribe = (listener: () => void): (() => void) => {
    this.#now = Date.now();
    this.#listeners.add(listener);
    this.#timer ??= setInterval(() => {
      this.#now = Date.now();
      for (const each of this.#listeners) {
        each();
      }
    }, tickMs);
    return () => {
      this.#listeners.delete(listener);
      if (this.#listeners.size === 0 && this.#timer !== null) {
        clearInterval(this.#timer);
        this.#timer = null;
      }
    };
  };

  /** The time as last told; while the clock is stopped, told afresh once it is a tick old, and the same until then. */
  public readonly now = (): number => {
    if (this.#timer === null && Date.now() - this.#now >= tickMs) {
      this.#now = Date.now();
    }
    return this.#now;
  };
}

const clock = new Clock();

/** Listens for nothing, for a status bar that shows no age: it starts no clock, so there is none to stop. */
function idle(): () => void {
  return () => {
    // Nothing started.
  };
}

function never(): number {
  return 0;
}

/** The time now, told again every few seconds while `ticking`, so an age stays current; 0, and no timer, while not. */
function useNow(ticking: boolean): number {
  return useSyncExternalStore(ticking ? clock.subscribe : idle, ticking ? clock.now : never);
}

export { Clock, useNow };
