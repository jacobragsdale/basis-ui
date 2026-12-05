// @vitest-environment happy-dom
/* The performance overlay's sampling: two grids of the same name keep their own figures, and the memory a browser
 * measures after the overlay closed is not set. */

import { afterEach, expect, test, vi } from "vite-plus/test";

import type { DrawStats } from "#grid/paint/stats.ts";
import { gridFigures } from "#tools/performance-figures.ts";
import { sampleMemory } from "#tools/performance-sampler.ts";

const stats = (frames: number, drawMs: number): DrawStats => ({
  cellDraws: 0,
  changes: [],
  copies: 0,
  drawMs,
  firstRows: null,
  frames,
  fullDraws: 0,
  latencyMs: [],
  paintedPx: 0,
});

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(performance, "measureUserAgentSpecificMemory");
});

test("two grids of the same name each keep their own drawing time", () => {
  const [first, second] = [document.createElement("div"), document.createElement("div")];
  const previous = new Map([
    [first, { drawMs: null, stats: stats(10, 10) }],
    [second, { drawMs: null, stats: stats(10, 100) }],
  ]);
  const now = [
    { element: first, name: "trades", stats: stats(20, 20) },
    { element: second, name: "trades", stats: stats(20, 300) },
  ];
  expect(gridFigures(now, previous, []).map((grid) => grid.drawMsPerFrame)).toStrictEqual([1, 20]);
});

test("sets no memory the browser measures once sampling has stopped", async () => {
  const measured = Promise.withResolvers<{ bytes: number }>();
  vi.stubGlobal("crossOriginIsolated", true);
  Reflect.set(performance, "measureUserAgentSpecificMemory", async () => measured.promise);
  const set = vi.fn<(memory: unknown) => void>();
  const stop = sampleMemory(set);
  await Promise.resolve();
  stop();
  set.mockClear();
  measured.resolve({ bytes: 1000 });
  await measured.promise;
  await Promise.resolve();
  await Promise.resolve();
  expect(set).not.toHaveBeenCalled();
});

test("measures nothing when stopped before its first measure", async () => {
  const set = vi.fn<(memory: unknown) => void>();
  sampleMemory(set)();
  await Promise.resolve();
  expect(set).not.toHaveBeenCalled();
});
