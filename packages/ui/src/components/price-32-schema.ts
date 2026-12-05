/* The Zod schema for a Price32Input's value, so a form's own check gives the parse reason as the field's error and
 * refuses to submit text that reads as no price, as amountSchema does for an AmountInput. It lives apart from
 * price-32-input.tsx because a component file exports only components. */

import { z } from "zod";

import { parsePrice32 } from "#numbers/price-32.ts";
import type { ThirtySecondsResult } from "#numbers/thirty-seconds.ts";

/** Takes what a Price32Input holds and gives the price. It accepts the price the input read, and rejects the text the
 * input holds while what was typed reads as no price, with the parser's reason, such as `"99-32" has more than 31
 * 32nds: a point has 32, so write 00 to 31.` `null`, an empty field, fails with "Enter a price, such as 99-16 or
 * 99.5."; add `.nullable()` for a field that may stay empty. Its input type takes `null`, as a form's values do while
 * the field is empty.
 *
 * @use For the field of a form that FormPrice32Field binds. For an amount, use amountSchema.
 * @see Price32Input, FormPrice32Field, parsePrice32, amountSchema */
function price32Schema(): z.ZodType<number, number | string | null> {
  return z
    .union([z.number(), z.string()])
    .nullable()
    .transform((held, context) => {
      if (typeof held === "number") {
        return held;
      }
      const reading: ThirtySecondsResult = parsePrice32(held ?? "");
      if (!reading.ok) {
        context.addIssue({ code: "custom", message: reading.reason });
        return z.NEVER;
      }
      return reading.value;
    });
}

export { price32Schema };
