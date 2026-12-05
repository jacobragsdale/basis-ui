// Running an async task for each item a few at a time, or one at a time, and keeping what became of each.

/** What became of one item: the value its task resolved to, or the error it failed with, beside the item. */
type EachResult<TItem, TValue> =
  | { readonly ok: true; readonly item: TItem; readonly value: TValue }
  | { readonly ok: false; readonly item: TItem; readonly error: unknown };

/** What became of `item`'s task, which never rejects. */
async function settle<TItem, TValue>(
  item: TItem,
  index: number,
  run: (item: TItem, index: number) => Promise<TValue>,
): Promise<EachResult<TItem, TValue>> {
  try {
    return { item, ok: true, value: await run(item, index) };
  } catch (error) {
    return { error, item, ok: false };
  }
}

/** Runs `run` for each item, at most `limit` at a time, starting them in the items' order, and resolves once every
 * one has finished, with what became of each, in the items' order: `{ ok: true, item, value }`, or `{ ok: false, item,
 * error }` for one that failed. A failure does not stop the rest, and nothing is sent twice, so a page can say "3
 * booked, 2 refused" and why. `limit` 1 runs them one after another, as an API that takes one request at a time
 * wants. It rejects only with a `RangeError`, when `limit` is not a positive integer.
 *
 * @use For one request per item, such as booking each row of an import or cancelling each selected trade, where a
 * loop's `await` fails the lint and `Promise.all` would send every request at once. For one request of all the items,
 * send them together.
 * @see partition, describeError, isApiError, FileImport
 *
 * @example
 * ```ts
 * import { eachLimited } from "@basis/ui/utils";
 *
 * async function cancel(tradeId: number): Promise<number> {
 *   return Promise.resolve(tradeId);
 * }
 *
 * const results = await eachLimited([1001, 1002, 1003], 1, cancel);
 * const refused = results.filter((result) => !result.ok); // each with its trade id and its error
 * ```
 */
async function eachLimited<TItem, TValue>(
  items: readonly TItem[],
  limit: number,
  run: (item: TItem, index: number) => Promise<TValue>,
): Promise<EachResult<TItem, TValue>[]> {
  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw new RangeError(`A limit of ${String(limit)} is not a positive integer.`);
  }
  const results: EachResult<TItem, TValue>[] = [];
  // One iterator that every worker takes the next item from, so each item runs once, in order.
  const queue = items.entries();
  const worker = async (): Promise<void> => {
    for (const [index, item] of queue) {
      // oxlint-disable-next-line no-await-in-loop -- a worker runs its items one after another, by design.
      results[index] = await settle(item, index, run);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}

export { eachLimited };
export type { EachResult };
