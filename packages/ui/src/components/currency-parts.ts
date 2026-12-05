/* A currency's symbol and minor units, as US English writes them, read from `Intl.NumberFormat` once per code: a column
 * of money asks for its currency's at every cell. */

/** US English's format for a currency, or `undefined` for a code that is not one. */
function currencyFormat(currency: string): Intl.NumberFormat | undefined {
  try {
    return new Intl.NumberFormat("en-US", { currency, style: "currency" });
  } catch {
    return undefined;
  }
}

/** A currency's symbol and minor units. */
interface CurrencyParts {
  readonly symbol: string;
  readonly decimals: number;
}

/** A currency's symbol and minor units, read from US English's format for it. */
function readCurrency(currency: string): CurrencyParts | undefined {
  const format = currencyFormat(currency);
  if (format === undefined) {
    return undefined;
  }
  const symbol = format.formatToParts(0).find((part) => part.type === "currency")?.value;
  const decimals = format.resolvedOptions().maximumFractionDigits ?? 2;
  return { decimals, symbol: symbol ?? currency };
}

/** The currencies read so far, `null` for a code that is not one: a column of money asks for its currency's at every
 * cell. Bounded, as an app may name any code. */
const currencyCacheSize = 64;
const currencies = new Map<string, CurrencyParts | null>();

/** A currency's symbol and minor units, as US English writes them: `$` and 2 for USD, `€` and 2 for EUR, `¥` and 0
 * for JPY; `undefined` for a code that is not a currency. Each code is read once. */
function currencyOf(currency: string): CurrencyParts | undefined {
  const cached = currencies.get(currency);
  if (cached !== undefined) {
    return cached ?? undefined;
  }
  const read = readCurrency(currency);
  if (currencies.size >= currencyCacheSize) {
    currencies.clear();
  }
  currencies.set(currency, read ?? null);
  return read;
}

export { currencyOf };
export type { CurrencyParts };
