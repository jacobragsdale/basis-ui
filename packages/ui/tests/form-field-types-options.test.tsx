/* The types of step 9.7's form fields for text and options, as form-field-types.test.tsx holds the first ones: each
 * takes only a TanStack Form field that can hold what its control writes, required, optional or nullable as the field
 * says, so a wrong pairing is a compile error. `vp check` type-checks this file, so each `@ts-expect-error` is an
 * assertion that the line does not compile; the tests themselves only build the elements. */

import { describe, expect, test } from "vite-plus/test";

import { FormEntityField } from "#components/form-entity-field.tsx";
import { FormTextareaField } from "#components/form-fields.tsx";
import {
  FormMultiSelectField,
  FormRadioField,
  FormSwitchField,
} from "#components/form-option-fields.tsx";

import { anySides, built, counterparty, fieldOf, sideOptions } from "./form-field-types-harness.ts";

describe("FormTextareaField", () => {
  test("takes a text field, required, optional or nullable as it says", () => {
    expect(
      built(
        <FormTextareaField field={fieldOf("memo")} label="Memo" />,
        <FormTextareaField field={fieldOf("memoOptional")} label="Memo" optional />,
        <FormTextareaField field={fieldOf("memoNullable")} label="Memo" nullable />,
      ),
    ).toBe(true);
  });

  test("refuses a field that cannot hold any text, or empty text as it holds it", () => {
    expect(
      built(
        // @ts-expect-error -- a textarea writes any text, which a "Buy" | "Sell" field cannot hold.
        <FormTextareaField field={fieldOf("side")} label="Side" />,
        // @ts-expect-error -- an optional field must say `optional`.
        <FormTextareaField field={fieldOf("memoOptional")} label="Memo" />,
        // @ts-expect-error -- a nullable field must say `nullable`.
        <FormTextareaField field={fieldOf("memoNullable")} label="Memo" />,
        // @ts-expect-error -- a required field cannot hold the `null` that `nullable` writes.
        <FormTextareaField field={fieldOf("memo")} label="Memo" nullable />,
      ),
    ).toBe(true);
  });
});

describe("FormRadioField", () => {
  test("takes a field of its options' values, required, optional or nullable", () => {
    expect(
      built(
        <FormRadioField field={fieldOf("side")} label="Side" options={sideOptions} />,
        <FormRadioField
          field={fieldOf("sideOptional")}
          label="Side"
          options={sideOptions}
          optional
        />,
        <FormRadioField
          field={fieldOf("sideNullable")}
          label="Side"
          options={sideOptions}
          nullable
        />,
        <FormRadioField field={fieldOf("memo")} label="Side" options={anySides} />,
      ),
    ).toBe(true);
  });

  test("refuses options whose values the field cannot hold", () => {
    expect(
      built(
        // @ts-expect-error -- options of any text could write text that is not "Buy" or "Sell".
        <FormRadioField field={fieldOf("side")} label="Side" options={anySides} />,
        // @ts-expect-error -- an option's text cannot go into a number field.
        <FormRadioField field={fieldOf("quantity")} label="Side" options={sideOptions} />,
        // @ts-expect-error -- a nullable field must say `nullable`.
        <FormRadioField field={fieldOf("sideNullable")} label="Side" options={sideOptions} />,
      ),
    ).toBe(true);
  });
});

describe("FormSwitchField", () => {
  test("takes a flag's field, required, optional or nullable", () => {
    expect(
      built(
        <FormSwitchField field={fieldOf("autoConfirm")} label="Auto-confirm" />,
        <FormSwitchField field={fieldOf("autoConfirmOptional")} label="Auto-confirm" optional />,
        <FormSwitchField field={fieldOf("autoConfirmNullable")} label="Auto-confirm" nullable />,
      ),
    ).toBe(true);
  });

  test("refuses a field that holds only `true`, or no flag", () => {
    expect(
      built(
        // @ts-expect-error -- a switch writes `false` too, which z.literal(true) cannot hold.
        <FormSwitchField field={fieldOf("confirmed")} label="Confirmed" />,
        // @ts-expect-error -- a switch writes a flag, which a text field cannot hold.
        <FormSwitchField field={fieldOf("memo")} label="Memo" />,
        // @ts-expect-error -- an optional flag must say `optional`.
        <FormSwitchField field={fieldOf("autoConfirmOptional")} label="Auto-confirm" />,
      ),
    ).toBe(true);
  });
});

describe("FormMultiSelectField", () => {
  test("takes an array field of its options' values, required, optional or nullable", () => {
    expect(
      built(
        <FormMultiSelectField field={fieldOf("books")} label="Sides" options={sideOptions} />,
        <FormMultiSelectField
          field={fieldOf("booksOptional")}
          label="Sides"
          options={sideOptions}
          optional
        />,
        <FormMultiSelectField
          field={fieldOf("booksNullable")}
          label="Sides"
          options={sideOptions}
          nullable
        />,
        <FormMultiSelectField field={fieldOf("names")} label="Names" options={anySides} />,
      ),
    ).toBe(true);
  });

  test("refuses a field that is not an array of the options' values", () => {
    expect(
      built(
        // @ts-expect-error -- options of any text could write text that is not "Buy" or "Sell".
        <FormMultiSelectField field={fieldOf("books")} label="Sides" options={anySides} />,
        // @ts-expect-error -- a multi-select writes a list, which a single choice's field cannot hold.
        <FormMultiSelectField field={fieldOf("side")} label="Side" options={sideOptions} />,
        // @ts-expect-error -- an optional list must say `optional`.
        <FormMultiSelectField
          field={fieldOf("booksOptional")}
          label="Sides"
          options={sideOptions}
        />,
      ),
    ).toBe(true);
  });
});

describe("FormEntityField", () => {
  test("takes a field of an item's value, required, optional or nullable", () => {
    expect(
      built(
        <FormEntityField field={fieldOf("memo")} {...counterparty} />,
        <FormEntityField field={fieldOf("memoOptional")} {...counterparty} optional />,
        <FormEntityField field={fieldOf("memoNullable")} {...counterparty} nullable />,
      ),
    ).toBe(true);
  });

  test("refuses a field that cannot hold any value", () => {
    expect(
      built(
        // @ts-expect-error -- an item's value is any text, which a "Buy" | "Sell" field cannot hold.
        <FormEntityField field={fieldOf("side")} {...counterparty} />,
        // @ts-expect-error -- a nullable field must say `nullable`.
        <FormEntityField field={fieldOf("memoNullable")} {...counterparty} />,
      ),
    ).toBe(true);
  });
});
