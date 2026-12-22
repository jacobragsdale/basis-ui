/* What one load gives its source to fetch with, while the page comes and goes. */

import { expect, test, vi } from "vite-plus/test";

import { ParallaxClient } from "#engine/client.ts";
import { start } from "#react/dataset-load.ts";
import type { DatasetSource } from "#react/dataset-load.ts";

import { fakeWorkers } from "./fake-worker.ts";

test("a source still waiting for its token when its page goes away starts no engine", async () => {
  const workers = fakeWorkers();
  const client = new ParallaxClient(workers.start);
  const token = Promise.withResolvers<null>();
  const failed = vi.fn<(error: unknown) => void>();
  const source: DatasetSource = async ({ fetch }) => {
    await token.promise;
    try {
      return await fetch("https://desk.test/api/positions");
    } catch (error: unknown) {
      failed(error);
      throw error;
    }
  };
  const leave = start(
    client,
    {
      engine: 0,
      name: "positions",
      primaryKey: null,
      receivedAtMicros: undefined,
      reloads: 0,
      source,
      sourceAsOfMicros: undefined,
    },
    () => undefined,
  );
  expect(workers.all).toHaveLength(1);
  // The component unmounts, and the provider closes its client.
  leave();
  client.close();
  // The token comes by a later task, as an answer from a server does.
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
  token.resolve(null);
  await vi.waitFor(() => {
    expect(failed).toHaveBeenCalledOnce();
  });
  expect(client.running).toBe(false);
  expect(workers.all.map((worker) => worker.terminated)).toStrictEqual([true]);
});
