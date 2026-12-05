/* The types of step 9.7's form fields for periods and prices, as form-field-types.test.tsx holds the first ones: each
 * takes only a TanStack Form field that can hold what its control writes, required, optional or nullable as the field
 * says. `vp check` type-checks this file, so each `@ts-expect-error` is an assertion that the line does not compile;
 * the tests themselves only build the elements. */

import { describe, expect, test } from "vite-plus/test";

import {
  FormDateRangeField,
  FormMonthField,
  FormTimeField,
} from "#components/form-period-fields.tsx";
import { FormPrice32Field } from "#components/form-price-field.tsx";

import { built, fieldOf } from "./form-field-types-harness.ts";

describe("FormDateRangeField", () => {
  test("takes a field of a range's ISO 8601 days, required, optional or nullable", () => {
    expect(
      built(
        <FormDateRangeField field={fieldOf("period")} label="Period" />,
        <FormDateRangeField field={fieldOf("periodOptional")} label="Period" optional />,
        <FormDateRangeField field={fieldOf("periodNullable")} label="Period" nullable />,
      ),
    ).toBe(true);
  });

  test("refuses a field that is not a range, or empty as it holds it", () => {
    expect(
      built(
        // @ts-expect-error -- a range is two dates, which a text field cannot hold.
        <FormDateRangeField field={fieldOf("memo")} label="Period" />,
        // @ts-expect-error -- a nullable range must say `nullable`.
        <FormDateRangeField field={fieldOf("periodNullable")} label="Period" />,
        // @ts-expect-error -- a required range cannot hold the `undefined` that `optional` writes.
        <FormDateRangeField field={fieldOf("period")} label="Period" optional />,
      ),
    ).toBe(true);
  });
});

describe("FormMonthField and FormTimeField", () => {
  test("take a field of ISO 8601 text, required, optional or nullable", () => {
    expect(
      built(
        <FormMonthField field={fieldOf("memo")} label="Month" />,
        <FormMonthField field={fieldOf("memoOptional")} label="Month" optional />,
        <FormMonthField field={fieldOf("memoNullable")} label="Month" nullable />,
        <FormTimeField field={fieldOf("memo")} label="Cut-off" />,
        <FormTimeField field={fieldOf("memoOptional")} label="Cut-off" optional />,
        <FormTimeField field={fieldOf("memoNullable")} label="Cut-off" nullable />,
      ),
    ).toBe(true);
  });

  test("refuse a field that cannot hold their text, or empty text as it holds it", () => {
    expect(
      built(
        // @ts-expect-error -- a month is written as text, which a number field cannot hold.
        <FormMonthField field={fieldOf("quantity")} label="Month" />,
        // @ts-expect-error -- a nullable field must say `nullable`.
        <FormMonthField field={fieldOf("memoNullable")} label="Month" />,
        // @ts-expect-error -- a time's text is not one of "Buy" and "Sell".
        <FormTimeField field={fieldOf("side")} label="Cut-off" />,
        // @ts-expect-error -- an optional field must say `optional`.
        <FormTimeField field={fieldOf("memoOptional")} label="Cut-off" />,
      ),
    ).toBe(true);
  });
});

describe("FormPrice32Field", () => {
  test("takes a field of price32Schema(), required, optional or nullable", () => {
    expect(
      built(
        <FormPrice32Field field={fieldOf("price")} label="Price" />,
        <FormPrice32Field field={fieldOf("priceOptional")} label="Price" optional />,
        <FormPrice32Field field={fieldOf("priceNullable")} label="Price" />,
      ),
    ).toBe(true);
  });

  test("refuses a number field, which cannot hold the text or the null it writes", () => {
    expect(
      built(
        // @ts-expect-error -- Price32Input writes unparsed text and `null`, which z.number() cannot hold.
        <FormPrice32Field field={fieldOf("quantity")} label="Price" />,
        // @ts-expect-error -- a text field cannot hold the price Price32Input writes.
        <FormPrice32Field field={fieldOf("memo")} label="Price" />,
        // @ts-expect-error -- an optional price must say `optional`.
        <FormPrice32Field field={fieldOf("priceOptional")} label="Price" />,
        // @ts-expect-error -- `null` is already what a price holds while empty, so it takes no `nullable`.
        <FormPrice32Field field={fieldOf("priceNullable")} label="Price" nullable />,
      ),
    ).toBe(true);
  });
});
