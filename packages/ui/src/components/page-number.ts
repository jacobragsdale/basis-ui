/* A page's number and a page's size as the API's pages count them: whole numbers from 1 that a double holds exactly,
 * so a page number an address or an app gives that is 0, negative, fractional, not a number or past 2^53 never
 * reaches a request or the table's footer as such. */

/** `value` when it is a page number, a whole number from 1 a double holds exactly, else none. */
function pageOrNone(value: unknown): number | undefined {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1 ? value : undefined;
}

/** `value` as a whole number from 1: its whole part, 1 where that is below 1 or not a number, and at most the largest
 * a double holds exactly. */
function atLeastOne(value: number): number {
  if (Number.isNaN(value)) {
    return 1;
  }
  return Math.min(Math.max(Math.floor(value), 1), Number.MAX_SAFE_INTEGER);
}

export { atLeastOne, pageOrNone };
