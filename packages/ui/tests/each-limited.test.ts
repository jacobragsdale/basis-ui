/* eachLimited: a task for each item, at most a limit at a time, started in the items' order, with what became of each
 * kept in that order, a failure beside the successes rather than in place of them. */

import { describe, expect, expectTypeOf, test } from "vite-plus/test";

import { eachLimited, partition, sleep } from "#utils/index.ts";
import type { EachResult } from "#utils/index.ts";

/** A task whose calls wait until the test lets each go, recording when each starts and how many run at once. */
function gated(): {
  readonly run: (item: string) => Promise<string>;
  readonly started: string[];
  readonly most: () => number;
  readonly finish: (item: string) => void;
  readonly fail: (item: string, error: Error) => void;
} {
  const started: string[] = [];
  const waiting = new Map<string, PromiseWithResolvers<string>>();
  let running = 0;
  let most = 0;
  const settled = (item: string): PromiseWithResolvers<string> => {
    const call = waiting.get(item);
    if (call === undefined) {
      throw new Error(`${item} has not started.`);
    }
    running -= 1;
    return call;
  };
  return {
    fail: (item, error) => {
      settled(item).reject(error);
    },
    finish: (item) => {
      settled(item).resolve(`${item} done`);
    },
    most: () => most,
    run: async (item) => {
      started.push(item);
      running += 1;
      most = Math.max(most, running);
      const call = Promise.withResolvers<string>();
      waiting.set(item, call);
      return call.promise;
    },
    started,
  };
}

/** Lets every settled promise's reactions run. */
async function flush(): Promise<void> {
  await sleep(0);
}

/** Finishes each item in turn, letting the task start its next item before the one after finishes. */
async function finishInTurn(
  finish: (item: string) => void,
  items: readonly string[],
): Promise<void> {
  for (const item of items) {
    finish(item);
    // oxlint-disable-next-line no-await-in-loop -- each finish lets the next item start before the one after.
    await flush();
  }
}

/** Reads a result's type, a success's value or a failure's error. */
function read(result: EachResult<string, number>): void {
  if (result.ok) {
    expectTypeOf(result.value).toEqualTypeOf<number>();
  } else {
    expectTypeOf(result.error).toEqualTypeOf<unknown>();
  }
}

describe(eachLimited, () => {
  test("runs at most the limit at a time, starting each as one before it finishes", async () => {
    const task = gated();
    const all = eachLimited(["a", "b", "c", "d", "e"], 2, task.run);
    await flush();
    const first = [...task.started];
    task.finish("b");
    await flush();
    expect([first, task.started]).toStrictEqual([
      ["a", "b"],
      ["a", "b", "c"],
    ]);
    await finishInTurn(task.finish, ["a", "c", "e", "d"]);
    await all;
    expect([task.started, task.most()]).toStrictEqual([["a", "b", "c", "d", "e"], 2]);
  });

  test("keeps the results in the items' order, whichever finished first", async () => {
    const task = gated();
    const all = eachLimited(["a", "b", "c"], 3, task.run);
    await flush();
    for (const item of ["c", "a", "b"]) {
      task.finish(item);
    }
    const results = await all;
    expect(results.map((result) => result.ok && result.value)).toStrictEqual([
      "a done",
      "b done",
      "c done",
    ]);
  });

  test("a limit of 1 runs one after another", async () => {
    const order: string[] = [];
    const results = await eachLimited([3, 1, 2], 1, async (delay, index) => {
      order.push(`start ${String(index)}`);
      await sleep(delay);
      order.push(`end ${String(index)}`);
      return delay * 10;
    });
    expect(order).toStrictEqual(["start 0", "end 0", "start 1", "end 1", "start 2", "end 2"]);
    expect(results).toStrictEqual([
      { item: 3, ok: true, value: 30 },
      { item: 1, ok: true, value: 10 },
      { item: 2, ok: true, value: 20 },
    ]);
  });

  test("keeps every item's result when some fail, each failure with its item and its error", async () => {
    const refused = new Error("Trade 1002 is settled.");
    const results = await eachLimited([1001, 1002, 1003], 2, async (tradeId) => {
      await Promise.resolve();
      if (tradeId === 1002) {
        throw refused;
      }
      return `cancelled ${String(tradeId)}`;
    });
    expect(results).toStrictEqual([
      { item: 1001, ok: true, value: "cancelled 1001" },
      { error: refused, item: 1002, ok: false },
      { item: 1003, ok: true, value: "cancelled 1003" },
    ]);
    const [done, failed] = partition(results, (result) => result.ok);
    expect(done.map((result) => result.item)).toStrictEqual([1001, 1003]);
    expect(failed.map((result) => !result.ok && result.error)).toStrictEqual([refused]);
  });

  test("a task that throws before it returns a promise is a failure too", async () => {
    const results = await eachLimited(["x"], 1, () => {
      throw new TypeError("Not a trade.");
    });
    expect(results).toStrictEqual([{ error: new TypeError("Not a trade."), item: "x", ok: false }]);
  });

  test("resolves at once with nothing for no items", async () => {
    await expect(eachLimited([], 3, async () => Promise.resolve(1))).resolves.toStrictEqual([]);
  });

  test.each([0, -1, 1.5, Number.NaN])("refuses a limit of %s", async (limit) => {
    await expect(eachLimited([1], limit, async () => Promise.resolve(1))).rejects.toThrow(
      RangeError,
    );
  });

  test("types each result as a success with its value or a failure with its error", () => {
    expectTypeOf(eachLimited<string, number>).returns.resolves.toEqualTypeOf<
      EachResult<string, number>[]
    >();
    read({ item: "a", ok: true, value: 1 });
  });
});
