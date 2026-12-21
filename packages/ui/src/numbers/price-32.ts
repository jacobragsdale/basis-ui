/* A Treasury price as a trader types it into a field: in 32nds, `99-16`, `99-16+` or `99-162`, as
 * `formatThirtySeconds` writes them (thirty-seconds.ts holds the convention), as a decimal such as `99.5`, or as a
 * bare handle such as `99`. Whatever is typed is read exactly, and a price must fall on the finest step the
 * convention writes, an eighth of a 32nd, 1/256 of a point: a decimal between two steps is refused with the nearest,
 * never rounded, so the price shown in 32nds is always the price held. A price is never negative here, since a field
 * takes a price, not a change in one. */

import { parseDecimal, powerOfTen } from "./decimal-text.ts";
import { exactThirtySeconds, parseThirtySeconds } from "./thirty-seconds.ts";
import type { ThirtySecondsResult } from "./thirty-seconds.ts";

/** The steps of a point a price falls on: 32nds, each in eighths. */
const eighthsPerPoint = 256n;
const none = 0n;

/** A decimal price, `99.5` or `.5`, or a bare handle, `99`. */
const decimalShape = /^(?:\d+(?:\.\d*)?|\.\d+)$/u;
/** A price in 32nds: the handle, a dash, two digits of 32nds, and an eighth or `+`. */
const thirtySecondsShape = /^\d+-\d\d[0-7+]?$/u;

const shapeReason = (text: string): string =>
  `"${text}" is not a price: write it in 32nds as 99-16, 99-16+ for a half or 99-162 for eighths, or as a decimal such as 99.5.`;

function refuse(reason: string): ThirtySecondsResult {
  return { ok: false, reason };
}

/** Reads a decimal price exactly, refusing one between two 256ths of a point with the nearest in 32nds. */
function decimalPrice(text: string): ThirtySecondsResult {
  const exact = parseDecimal(text);
  const eighths = exact.unscaled * eighthsPerPoint;
  const divisor = powerOfTen(exact.scale);
  if (eighths % divisor !== none) {
    const nearest = exactThirtySeconds(exact);
    return refuse(
      `"${text}" falls between two eighths of a 32nd: the nearest price is ${nearest}, or write it in 32nds.`,
    );
  }
  const steps = eighths / divisor;
  if (steps > BigInt(Number.MAX_SAFE_INTEGER)) {
    return refuse(`"${text}" is too large for a price.`);
  }
  // A count of 256ths below 2^53 is exact as a double, and so is its quotient by 256.
  return { ok: true, value: Number(steps) / Number(eighthsPerPoint) };
}

/** Reads a price as a trader types it: `99-16` is 99.5, `99-16+` 99.515625, `99-162` 99.5078125, `99-164` the same
 * as `99-16+`, `99.5` 99.5 and `99` 99. Every price `formatThirtySeconds` writes, but a negative one, reads back as
 * the price it was written from. Refused, with a reason a field shows: empty text, a negative price, a 32nd past 31
 * (`99-32`), a 32nd not written in two digits (`99-1`), anything after the eighth (`99-16++`), and a decimal between
 * two eighths of a 32nd, such as `99.51`, whose reason names the nearest.
 *
 * @use For a price typed into a field in 32nds, in the schema of an Input's text. For a signed change in 32nds, use
 * parseThirtySeconds; to write a price in 32nds, formatThirtySeconds.
 * @see parseThirtySeconds, formatThirtySeconds */
function parsePrice32(text: string): ThirtySecondsResult {
  const trimmed = text.trim();
  if (trimmed === "") {
    return refuse("Enter a price, such as 99-16 or 99.5.");
  }
  if (trimmed.startsWith("-")) {
    return refuse(`"${text}" is negative: a price is above zero, such as 99-16.`);
  }
  if (decimalShape.test(trimmed)) {
    return decimalPrice(trimmed);
  }
  // The convention's shape, whose 32nds parseThirtySeconds holds to 00 to 31.
  return thirtySecondsShape.test(trimmed) ? parseThirtySeconds(trimmed) : refuse(shapeReason(text));
}

export { parsePrice32 };
