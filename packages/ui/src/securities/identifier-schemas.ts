/* Zod schemas for a CUSIP, an ISIN and a SEDOL, each read by its parse function, so a form's field or a FileImport's
 * cell is refused with the parser's reason, such as `"91282CRF1" is not a CUSIP: its check digit should be 0; look for
 * a mistyped character.`, rather than a fixed "Not a CUSIP.", and parses to the branded type. */

import { z } from "zod";

import { parseCusip, parseIsin, parseSedol } from "./identifiers.ts";
import type { Cusip, IdentifierReading, Isin, Sedol } from "./identifiers.ts";

/** A schema that reads text with `parse`, giving its reason as the issue, and "Enter a NAME." for blank text. */
function identifierSchema<TValue>(
  parse: (text: string) => IdentifierReading<TValue>,
  blank: string,
): z.ZodType<TValue, string> {
  return z.string().transform((text, context) => {
    const reading: IdentifierReading<TValue> =
      text.trim() === "" ? { ok: false, reason: blank } : parse(text);
    if (!reading.ok) {
      context.addIssue({ code: "custom", message: reading.reason });
      return z.NEVER;
    }
    return reading.value;
  });
}

/** Text read as a CUSIP by `parseCusip`, trimmed and in upper case, giving the `Cusip`; refused with `parseCusip`'s
 * reason, or "Enter a CUSIP." while blank.
 *
 * @use For a CUSIP a form's field or a FileImport's column holds: `z.object({ cusip: cusipSchema() })`. To read one in
 * code, use parseCusip; for text that may be any of the three identifiers, parseSecurityIdentifier.
 * @see parseCusip, isinSchema, sedolSchema, FileImport, FormSecurityField
 *
 * @example
 * ```ts
 * import { cusipSchema } from "@basis/ui/securities";
 * import { z } from "zod";
 *
 * const ticket = z.object({ cusip: cusipSchema() });
 * ticket.safeParse({ cusip: "91282CRF1" }).error?.issues[0]?.message;
 * // "91282CRF1" is not a CUSIP: its check digit should be 0; look for a mistyped character.
 * ```
 */
function cusipSchema(): z.ZodType<Cusip, string> {
  return identifierSchema(parseCusip, "Enter a CUSIP.");
}

/** Text read as an ISIN by `parseIsin`, trimmed and in upper case, giving the `Isin`; refused with `parseIsin`'s
 * reason, or "Enter an ISIN." while blank. */
function isinSchema(): z.ZodType<Isin, string> {
  return identifierSchema(parseIsin, "Enter an ISIN.");
}

/** Text read as a SEDOL by `parseSedol`, trimmed and in upper case, giving the `Sedol`; refused with `parseSedol`'s
 * reason, or "Enter a SEDOL." while blank. */
function sedolSchema(): z.ZodType<Sedol, string> {
  return identifierSchema(parseSedol, "Enter a SEDOL.");
}

export { cusipSchema, isinSchema, sedolSchema };
