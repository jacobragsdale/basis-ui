/* How main-thread.test.tsx waits for frames and observes long ones. */

import { z } from "zod";

/** The test runner's own window, which the tests' frame shares an event loop with. Chromium reports long animation
 * frames to the top window alone, for every frame of its origin, so the tests' frame observes through it. */
function topObserver(): typeof PerformanceObserver {
  const top = globalThis.top ?? globalThis;
  return z
    .custom<typeof PerformanceObserver>((value) => typeof value === "function")
    .parse(Reflect.get(top, "PerformanceObserver"));
}

/** Waits for the next frame. */
async function nextFrame(): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<number>();
  requestAnimationFrame(resolve);
  await promise;
}

/** Waits for `count` frames, one after another. */
async function frames(count: number): Promise<void> {
  if (count > 0) {
    await nextFrame();
    await frames(count - 1);
  }
}

/** Waits `ms` milliseconds. */
async function pause(ms: number): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<undefined>();
  setTimeout(resolve, ms);
  await promise;
}

export { frames, pause, topObserver };
