/* The text `Formatted` shows for a number by its display format, as a string: what a DataTable's numeric column shows
 * and its filter matches, so a search finds `5,000,000`, `99-16+` or a signed column's `+0.25` as the cell shows it. */

import type { DisplayFormat } from "#format/display-format.ts";
import type { ThirtySecondsPrecision } from "#numbers/thirty-seconds.ts";

import { bpsText, moneyText, numText, pctText, price32Text, textOf } from "./num-text.ts";
import type { NumericValue, Shown } from "./num-text.ts";

/** The precision `Price32` shows for each step a format names. */
const precisionOf: Readonly<
  Record<"32nd" | "half" | "quarter" | "eighth", ThirtySecondsPrecision>
> = {
  "32nd": "thirty-seconds",
  eighth: "eighths",
  half: "halves",
  quarter: "quarters",
};

/** A number by its display format, as `Formatted` shows it, with the way it points; by the formatter's defaults
 * without one, two decimals for every double, a whole one too, so a column's figures line up. */
function formattedShown(value: NumericValue, format: DisplayFormat | undefined): Shown {
  switch (format?.kind) {
    case undefined: {
      return numText(value);
    }
    case "money": {
      return moneyText(value, format.currency, { decimals: format.decimals });
    }
    case "pct": {
      return pctText(value, { decimals: format.decimals });
    }
    case "bps": {
      return bpsText(value, { decimals: format.decimals });
    }
    case "price32": {
      return price32Text(value, { precision: precisionOf[format.step ?? "32nd"] });
    }
    case "number":
    case "price": {
      return numText(value, { decimals: format.decimals });
    }
    default: {
      throw new TypeError("A display format has a kind readDisplayFormat does not read.");
    }
  }
}

/** A number's text by its display format, as `Formatted` shows it, with its sign when `signed`, as `<Formatted
 * signed />` writes it; by the formatter's defaults without a format. */
function formattedText(
  value: NumericValue,
  format: DisplayFormat | undefined,
  signed = false,
): string {
  return textOf(formattedShown(value, format), signed);
}

export { formattedShown, formattedText, precisionOf };
