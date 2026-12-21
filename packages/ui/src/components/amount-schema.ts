/* The Zod schema for an AmountInput's value, so a form's own check gives the parse reason as the field's error and
 * refuses to submit text that reads as no number. It lives apart from amount-input.tsx because a component file exports
 * only components. */

import { z } from "zod";

import { amountSuffixes, parseAmount } from "#format/parse.ts";
import type { ParseResult, Suffixes } from "#format/parse.ts";

/** Optional numeric guardrails checked by `amountSchema` after parsing. */
interface AmountBounds {
  /** Smallest allowed numeric value (inclusive). */
  readonly min?: number | undefined;
  /** Largest allowed numeric value (inclusive). */
  readonly max?: number | undefined;
  /** Required step size (e.g. `1000` for par increments or `0.01` for cents). */
  readonly tick?: number | undefined;
}

/** How far a small value may sit from its tick, as a computed one such as `0.1 + 0.2` does. */
const tickEpsilon = 1e-9;
/** How far a large value may, as a share of it: a few steps between neighbouring doubles, which are wider than
 * `tickEpsilon` past a few million. */
const tickShare = 4 * Number.EPSILON;

function isOnTick(value: number, tick: number): boolean {
  const nearest = Math.round(value / tick) * tick;
  return Math.abs(nearest - value) <= Math.max(tickEpsilon, Math.abs(value) * tickShare);
}

/** Checks `value` against optional `bounds` and returns the first violation message, or `undefined`. */
function boundProblem(value: number, bounds: AmountBounds | undefined): string | undefined {
  if (bounds === undefined) {
    return undefined;
  }
  if (bounds.min !== undefined && value < bounds.min) {
    return `Must be at least ${String(bounds.min)}.`;
  }
  if (bounds.max !== undefined && value > bounds.max) {
    return `Must be at most ${String(bounds.max)}.`;
  }
  if (bounds.tick !== undefined && bounds.tick > 0 && !isOnTick(value, bounds.tick)) {
    return `Must be a multiple of ${String(bounds.tick)}.`;
  }
  return undefined;
}

function readHeld(held: number | string | null, suffixes: Suffixes): ParseResult {
  if (typeof held === "number") {
    return { ok: true, value: held };
  }
  return held === null ? { ok: false, reason: "Enter an amount." } : parseAmount(held, suffixes);
}

/** Takes what an AmountInput holds and gives the number. It accepts the number the input read, and rejects the text
 * the input holds while what was typed reads as no number, with the parser's reason, such as `"k" is not a suffix this
 * field accepts: use m, mm, bn.` Optional `bounds` enforce `min`, `max` and `tick` increments. */
function amountSchema(
  suffixes: Suffixes = amountSuffixes,
  bounds?: AmountBounds,
): z.ZodType<number, number | string | null> {
  return z
    .union([z.number(), z.string()])
    .nullable()
    .transform((held, context) => {
      const reading = readHeld(held, suffixes);
      if (!reading.ok) {
        context.addIssue({ code: "custom", message: reading.reason });
        return z.NEVER;
      }
      const problem = boundProblem(reading.value, bounds);
      if (problem !== undefined) {
        context.addIssue({ code: "custom", message: problem });
        return z.NEVER;
      }
      return reading.value;
    });
}

export { amountSchema };
export type { AmountBounds };
