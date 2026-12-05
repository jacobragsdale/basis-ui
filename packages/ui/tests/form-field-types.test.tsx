/* The form fields' types: each takes only a TanStack Form field that can hold what its control writes, so a field of
 * the wrong type is a compile error, and a field the schema lets be empty must say how. `vp check` type-checks this
 * file, so each `@ts-expect-error` is an assertion that the line does not compile, which fails once it does; the
 * tests themselves only build the elements. A field here is typed as TanStack Form's `form.Field` gives it, for a
 * value of the schema's input type: its `handleChange` takes the value or an updater of it, as TanStack Form's
 * `Updater` does. */

import { isValidElement } from "react";
import type { ReactElement } from "react";
import { describe, expect, test } from "vite-plus/test";
import { z } from "zod";

import { amountSchema } from "#components/amount-schema.ts";
import { FormCheckboxField, FormSelectField } from "#components/form-choice-fields.tsx";
import { FormAmountField, FormDateField, FormTextField } from "#components/form-fields.tsx";
import { FormSecurityField } from "#components/form-security-field.tsx";

const ticket = z.object({
  agreed: z.boolean(),
  confirmed: z.literal(true),
  face: amountSchema(),
  faceNullable: amountSchema().nullable(),
  faceOptional: amountSchema().optional(),
  memo: z.string(),
  memoNullable: z.string().nullable(),
  memoNullish: z.string().nullish(),
  memoOptional: z.string().optional(),
  quantity: z.number(),
  side: z.enum(["Buy", "Sell"]),
  sideNullable: z.enum(["Buy", "Sell"]).nullable(),
  sideOptional: z.enum(["Buy", "Sell"]).optional(),
});

type Ticket = z.input<typeof ticket>;

const values: Ticket = {
  agreed: false,
  confirmed: true,
  face: null,
  faceNullable: null,
  memo: "",
  memoNullable: null,
  quantity: 0,
  side: "Buy",
  sideNullable: null,
};

/** A field as TanStack Form's `form.Field` gives it, for a value of type `TValue`. */
interface TanStackField<TValue> {
  readonly name: string;
  readonly state: {
    readonly value: TValue;
    readonly meta: { readonly errors: readonly never[]; readonly isTouched: boolean };
  };
  readonly handleChange: (updater: TValue | ((previous: TValue) => TValue)) => void;
  readonly handleBlur: () => void;
}

/** A handler that does nothing: these fields are never rendered. */
function ignore(): void {
  // The elements are only built, so nothing calls it.
}

function fieldOf<TName extends keyof Ticket>(name: TName): TanStackField<Ticket[TName]> {
  return {
    handleBlur: ignore,
    handleChange: ignore,
    name,
    state: { meta: { errors: [], isTouched: false }, value: values[name] },
  };
}

const sides = [
  { label: "Buy", value: "Buy" },
  { label: "Sell", value: "Sell" },
] as const;
/** Options whose values are any text, as `.map` over a list of strings gives them. */
const anySides = ["Buy", "Sell"].map((side) => ({ label: side, value: side }));

const search = async (): Promise<readonly string[]> => Promise.resolve([]);
const security = { itemKey: String, itemLabel: String, label: "Bond", search } as const;

function built(...elements: readonly ReactElement[]): boolean {
  return elements.every((element) => isValidElement(element));
}

describe("FormTextField", () => {
  test("takes a text field, required, optional or nullable as it says", () => {
    expect(
      built(
        <FormTextField field={fieldOf("memo")} label="Memo" />,
        <FormTextField field={fieldOf("memoOptional")} label="Memo" optional />,
        <FormTextField field={fieldOf("memoNullable")} label="Memo" nullable />,
        <FormTextField field={fieldOf("memoNullish")} label="Memo" nullable />,
      ),
    ).toBe(true);
  });

  test("refuses a field that cannot hold any text, or empty text as it holds it", () => {
    expect(
      built(
        // @ts-expect-error -- the input writes any text, which a "Buy" | "Sell" field cannot hold.
        <FormTextField field={fieldOf("side")} label="Side" />,
        // @ts-expect-error -- the input writes text, which a number field cannot hold.
        <FormTextField field={fieldOf("quantity")} label="Quantity" />,
        // @ts-expect-error -- an optional field must say `optional`, to hold `undefined` while empty.
        <FormTextField field={fieldOf("memoOptional")} label="Memo" />,
        // @ts-expect-error -- a nullable field must say `nullable`, to hold `null` while empty.
        <FormTextField field={fieldOf("memoNullable")} label="Memo" />,
        // @ts-expect-error -- a required field cannot hold the `undefined` that `optional` writes.
        <FormTextField field={fieldOf("memo")} label="Memo" optional />,
        // @ts-expect-error -- a required field cannot hold the `null` that `nullable` writes.
        <FormTextField field={fieldOf("memo")} label="Memo" nullable />,
        // @ts-expect-error -- an optional field cannot hold the `null` that `nullable` writes.
        <FormTextField field={fieldOf("memoOptional")} label="Memo" nullable />,
      ),
    ).toBe(true);
  });
});

describe("FormAmountField", () => {
  test("takes a field of amountSchema(), required, optional or nullable", () => {
    expect(
      built(
        <FormAmountField field={fieldOf("face")} label="Face" />,
        <FormAmountField field={fieldOf("faceOptional")} label="Face" optional />,
        <FormAmountField field={fieldOf("faceNullable")} label="Face" />,
      ),
    ).toBe(true);
  });

  test("refuses a number field, which cannot hold the text or the null it writes", () => {
    expect(
      built(
        // @ts-expect-error -- AmountInput writes unparsed text and `null`, which z.number() cannot hold.
        <FormAmountField field={fieldOf("quantity")} label="Quantity" />,
        // @ts-expect-error -- a text field cannot hold the number AmountInput writes.
        <FormAmountField field={fieldOf("memo")} label="Memo" />,
        // @ts-expect-error -- an optional amount must say `optional`.
        <FormAmountField field={fieldOf("faceOptional")} label="Face" />,
        // @ts-expect-error -- a required amount cannot hold the `undefined` that `optional` writes.
        <FormAmountField field={fieldOf("face")} label="Face" optional />,
      ),
    ).toBe(true);
  });
});

describe("FormDateField", () => {
  test("takes a field of ISO 8601 text, required, optional or nullable", () => {
    expect(
      built(
        <FormDateField field={fieldOf("memo")} label="Settles" />,
        <FormDateField field={fieldOf("memoOptional")} label="Settles" optional />,
        <FormDateField field={fieldOf("memoNullable")} label="Settles" nullable />,
      ),
    ).toBe(true);
  });

  test("refuses a field that cannot hold a date's text", () => {
    expect(
      built(
        // @ts-expect-error -- a date is written as text, which a number field cannot hold.
        <FormDateField field={fieldOf("quantity")} label="Settles" />,
        // @ts-expect-error -- a date's text is not one of "Buy" and "Sell".
        <FormDateField field={fieldOf("side")} label="Settles" />,
        // @ts-expect-error -- a nullable field must say `nullable`.
        <FormDateField field={fieldOf("memoNullable")} label="Settles" />,
      ),
    ).toBe(true);
  });
});

describe("FormSelectField", () => {
  test("takes a field of its options' values, required, optional or nullable", () => {
    expect(
      built(
        <FormSelectField field={fieldOf("side")} label="Side" options={sides} />,
        <FormSelectField field={fieldOf("sideOptional")} label="Side" options={sides} optional />,
        <FormSelectField field={fieldOf("sideNullable")} label="Side" options={sides} nullable />,
        <FormSelectField field={fieldOf("memo")} label="Side" options={anySides} />,
      ),
    ).toBe(true);
  });

  test("refuses options whose values the field cannot hold", () => {
    expect(
      built(
        // @ts-expect-error -- options of any text could write text that is not "Buy" or "Sell".
        <FormSelectField field={fieldOf("side")} label="Side" options={anySides} />,
        // @ts-expect-error -- an option's text cannot go into a number field.
        <FormSelectField field={fieldOf("quantity")} label="Side" options={sides} />,
        // @ts-expect-error -- an optional field must say `optional`.
        <FormSelectField field={fieldOf("sideOptional")} label="Side" options={sides} />,
      ),
    ).toBe(true);
  });
});

describe("FormSecurityField", () => {
  test("takes a field of an identifier's text, required, optional or nullable", () => {
    expect(
      built(
        <FormSecurityField field={fieldOf("memo")} {...security} />,
        <FormSecurityField field={fieldOf("memoOptional")} {...security} optional />,
        <FormSecurityField field={fieldOf("memoNullable")} {...security} nullable />,
      ),
    ).toBe(true);
  });

  test("refuses a field that cannot hold any identifier", () => {
    expect(
      built(
        // @ts-expect-error -- an identifier is any text, which a "Buy" | "Sell" field cannot hold.
        <FormSecurityField field={fieldOf("side")} {...security} />,
        // @ts-expect-error -- a nullable field must say `nullable`.
        <FormSecurityField field={fieldOf("memoNullable")} {...security} />,
      ),
    ).toBe(true);
  });
});

describe("FormCheckboxField", () => {
  test("takes a flag's field and refuses one that holds only `true`, or no flag", () => {
    expect(
      built(
        <FormCheckboxField field={fieldOf("agreed")} label="Agreed" />,
        // @ts-expect-error -- a checkbox writes `false` too, which z.literal(true) cannot hold.
        <FormCheckboxField field={fieldOf("confirmed")} label="Confirmed" />,
        // @ts-expect-error -- a checkbox writes a flag, which a text field cannot hold.
        <FormCheckboxField field={fieldOf("memo")} label="Memo" />,
      ),
    ).toBe(true);
  });
});
