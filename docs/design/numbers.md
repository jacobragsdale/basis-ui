# Numbers, dates and forms

Part of [the basis-ui design](../design.md). [The decisions](../decisions.md) give each decision's date and reason.

## Components for numbers, dates and forms

- **Numbers and dates.** `Num`, `Money`, `Pct`, `Bps`, `Price32` and `DateTime` display values by parallax's rules
  (Excel's display rules and the New York time zone), so a number reads the same in a card as in the grid. Each number
  component takes a number, as [every API sends one](#numbers), and a column's display format, so a page never
  chooses decimals. The formatter is a TypeScript port of parallax's Rust formatter, tested against fixtures the Rust
  writes. `AmountInput` reads `1.5m`, `250k` and `25bp`, parses the text exactly, returns it as a number, and shows the
  full number back. Each field declares the suffixes it accepts, because in bond markets `M` means thousands, so `5M`
  par is $5,000. `AsOfDatePicker` knows
  business days on its declared calendar, SIFMA by default, `DatePicker` takes any date, such as a maturity,
  `MonthPicker` a month, and `DateRangePicker` offers month, quarter and year to date, the period before and the past
  month, three months and year, takes a range typed and clears (step 6.7.5, 2026-11-11).
- **Forms.** Fields bind to the Zod schemas orval generates, so a form checks what the API's document declares. Errors
  the API returns land on the fields they name. Each field is one of `@basis/ui`'s form fields, bound to a TanStack Form field,
  so no page writes the binding. Leaving a page with unsaved changes asks first, through TanStack Router's blocker and
  the browser's prompt, and a destructive action asks for its subject's name to be typed (step 6.7.6, 2026-11-11). basis's contract names each field at fault in
  a 422's `errors`, RFC 9457's own list of `{detail, pointer}`, with `{detail, parameter}` for a query or path
  parameter, the shape spike 0.2 found and basis-ui asked basis for (jacobragsdale/basis#7). `fieldErrors` names each
  field as TanStack Form does, so the errors go straight onto the form; the example app's settlement form does this.
  Any other refusal is the form's own error, shown by `ErrorAlert` in the API's words, with an `action` where the
  page can answer it: a form whose API guards a record by its version holds the version it opened on as one of its
  values, and a 409 offers "Load the latest version", which resets the form to the record as it is now, so a refetch
  never replaces what the user typed unseen (step 9.23, 2026-12-05).

A ticket draft belongs to its storage key. While a restore prompt is open, edits leave the stored copy intact.
Restore applies the fields as dirty edits. A rejected submission keeps the checkpoint. Successful submission
and explicit discard cancel the pending save and clear storage. The next edit starts a fresh checkpoint.

## Numbers

Every number an API sends is a double: a JSON number or an Arrow `float64` column, never a decimal string. Python never
rounds. The UI rounds once, at display, by parallax's rule: the value to 15 significant digits, half away from zero,
then to the decimals shown. Parallax's formatter and its TypeScript port both follow it, so a value reads the same in
the grid, a chart, a card and a form. Without decimals set, a double shows two, and `Num` and `numberText` show a whole
number with none, as the formatter writes an integer, so a count reads `58`; a display format and a table's column
keep two for every value, a whole one too, so a column's figures line up (step 9.23).

- **One unit.** Rates and spreads are fractions: 0.0525 is 5.25% and 525 bp. `Pct`, `Bps` and the formatter take a
  fraction and offer no unit for a value already in percent or basis points.
- **Inputs.** `AmountInput` parses its text exactly, suffix included, then converts the result to a number, so `1.1m`
  is the double nearest 1,100,000. A rate needs its unit, by the maintainer's decision of [2026-11-13](../decisions.md#decided): a field whose
  suffixes are a rate's, `rateSuffixes`, refuses a bare number with a reason that names the units, `"25" needs a unit:
  write 25% or 25bp.`, since `25` once committed 2,500% with no hint; a bare `0` stands, and the echo under the field
  reads as a percentage, `= 0.25%` for `25bp`. The rule is the suffix set's, so a spread of `rateSuffixes` keeps it,
  and amounts and prices take a bare number as before. Digits too many for a double are refused, never read as
  `Infinity`.
- **No sums by default.** Most of a desk's numbers, its prices, yields, spreads and durations, do not add, so nothing
  sums a column on its own, by the maintainer's choice on [2026-11-08](../decisions.md#decided): a grid's totals row counts its rows until a
  column's menu picks a sum, and a number put in a pivot's values starts as its mean. A sum is written into a layout
  where it means something, such as a book's market value.
- **Totals.** A total on screen comes from parallax's exact sums or from `sumPrecise`, never from adding rounded
  doubles.
- **One formatter.** The preset rejects display rounding in app code (`toFixed`, `toPrecision`, `toLocaleString`,
  `Math.round`, `Intl.NumberFormat`, and `Math.ceil(n * 100) / 100` with its `floor` and `trunc` forms) and date
  formatting (`toLocaleDateString`, `toLocaleTimeString`, `Intl.DateTimeFormat` and `Intl.RelativeTimeFormat`), and
  each error names the component to use instead, or `numberText` for a number inside text such as a toast's,
  `roundToTick` for a value rounded to a step, and `DateTime` or `relativeTime` for a date; code that needs an integer
  for anything but display uses `Math.floor` or `Math.trunc`. The components and parallax
  are the only formatters.
- **Display formats.** basis writes each number's display format, so a page never chooses decimals. A dataset column
  carries it in its Arrow field's metadata, under the key `basis.format` as a JSON string, and a property of the API's
  document as `x-basis-format` on its schema, the columns of Arrow responses included. Parallax's grid, pivot and
  charts format a column by it unless a layout sets a format, and the number components take the same object.

  | `kind`    | Fields                                                                  | Shows                 |
  | --------- | ----------------------------------------------------------------------- | --------------------- |
  | `number`  | `decimals`                                                              | `1,234.50`            |
  | `money`   | `currency`, ISO 4217; `decimals`, the currency's minor units unless set | `$1,234.50`           |
  | `pct`     | `decimals`                                                              | 0.0525 as `5.25%`     |
  | `bps`     | `decimals`                                                              | 0.0525 as `525 bp`    |
  | `price`   | `decimals`                                                              | `99.516`              |
  | `price32` | `step`: `32nd` unless set, or `half`, `quarter` or `eighth`             | 99.515625 as `99-16+` |

  `decimals` is an integer from 0 to 15. The UI ignores fields it does not know and treats an unknown kind as no
  format, so basis can add to the object; basis refuses an unknown kind, a currency missing from its ISO 4217 list, or
  decimals out of range when a route is declared (basis's step 2.13). The shape was agreed with basis on 2026-11-07.

Parallax still reads `Decimal128` columns exactly, since it reads any Arrow, but no API sends them.

## Utilities

`@basis/ui` carries the utilities apps need, in four modules, so that no app adds lodash, a date library or a decimal
library. They do display arithmetic only: anything with a market convention, such as accrued interest, day counts,
yields, risk or returns over long series, is computed by the API, so the firm has one implementation of each.

| Module                 | What it holds                                                                                                                                                                                                                                                                                                                                                                       |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@basis/ui/numbers`    | `sumPrecise`, the exact sum of doubles; tick rounding; Treasury prices in 32nds; percent change and shares of a total                                                                                                                                                                                                                                                               |
| `@basis/ui/dates`      | Business days on the SIFMA calendar, the default, since the firm trades US fixed income, then the NYSE's and TARGET2's for euro settlement, each its rules plus a dated list of exceptions, since markets close on unscheduled days; month, quarter and year to date; settlement dates; market status; tenors such as `3M` and `10Y`; how stale a time is                           |
| `@basis/ui/securities` | CUSIP, ISIN and SEDOL checks, CUSIP to ISIN, branded identifier types, so a ticker cannot pass where a CUSIP is due, and Zod schemas that refuse with the checks' reasons                                                                                                                                                                                                           |
| `@basis/ui/utils`      | The collection helpers modern JavaScript lacks (`keyBy`, `partition`, `chunk`, `uniqBy`, a multi-key `sortBy` and others), `deepEqual` and `stableStringify`, `debounce` and `throttle`, `eachLimited`, a task per item a few or one at a time that keeps each item's result or error, type guards such as `assertNever`, and CSV and TSV writers that neutralize formula injection |

A date field names its calendar, SIFMA unless it says otherwise. Dates use Temporal, which Chrome and Edge have shipped
since version 144, the oldest the UI supports, so no date library is needed; grouping uses `Object.groupBy`, cloning `structuredClone`, and set
operations the Set methods. `AmountInput` parses its text exactly, normalizing leading currency symbols on amounts/par and non-breaking spaces, by
moving the decimal point by its suffix's power of ten before converting to a number; `amountSchema` accepts optional
`min`/`max`/`tick` bounds, and `FormAmountField` accepts soft-limit `warn` callbacks. `Form*Field` reveals errors after
blur or submit attempt so typing never flashes premature errors on the first keystroke. Date pickers accept desk
shorthand (`t`, `today`, `t+N`, `t-N`, `M/D`, and tenors such as `3M` or `10Y`), `Num` and `Money` attach unabbreviated
`title` tooltips when abbreviated and accept `emptyText`, and `DateTime` accepts `showZone`. The calendars are tested
against the exchanges' published holidays. The preset's `no-restricted-imports` rejects `lodash`, `lodash-es`,
`underscore`,
`es-toolkit`, `moment`, `date-fns`, `dayjs`, `decimal.js` and `big.js` in apps, as it does `recharts`, `react-hook-form`,
`sonner` and React Aria, which [Decided against](../decisions.md#decided-against) names, and each error names the module, the
component or the native API to use instead.
