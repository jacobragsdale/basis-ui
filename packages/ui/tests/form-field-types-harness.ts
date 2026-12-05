/* What the type tests of step 9.7's form fields share: a schema with a field of each kind, each required, optional and
 * nullable, a TanStack Form field for any of them, and options and a search to pair them with. Its fields are never
 * rendered. */

import { isValidElement } from "react";
import type { ReactElement } from "react";
import { z } from "zod";

import { price32Schema } from "#components/price-32-schema.ts";

const isoRange = z.object({ end: z.iso.date(), start: z.iso.date() });
const sides = z.enum(["Buy", "Sell"]);

const instruction = z.object({
  autoConfirm: z.boolean(),
  autoConfirmNullable: z.boolean().nullable(),
  autoConfirmOptional: z.boolean().optional(),
  books: z.array(sides),
  booksNullable: z.array(sides).nullable(),
  booksOptional: z.array(sides).optional(),
  confirmed: z.literal(true),
  memo: z.string(),
  memoNullable: z.string().nullable(),
  memoOptional: z.string().optional(),
  names: z.array(z.string()),
  period: isoRange,
  periodNullable: isoRange.nullable(),
  periodOptional: isoRange.optional(),
  price: price32Schema(),
  priceNullable: price32Schema().nullable(),
  priceOptional: price32Schema().optional(),
  quantity: z.number(),
  side: sides,
  sideNullable: sides.nullable(),
  sideOptional: sides.optional(),
});

type Instruction = z.input<typeof instruction>;

const values: Instruction = {
  autoConfirm: false,
  autoConfirmNullable: null,
  books: [],
  booksNullable: null,
  confirmed: true,
  memo: "",
  memoNullable: null,
  names: [],
  period: { end: "2026-11-30", start: "2026-11-02" },
  periodNullable: null,
  price: null,
  priceNullable: null,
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

function fieldOf<TName extends keyof Instruction>(name: TName): TanStackField<Instruction[TName]> {
  return {
    handleBlur: ignore,
    handleChange: ignore,
    name,
    state: { meta: { errors: [], isTouched: false }, value: values[name] },
  };
}

const sideOptions = [
  { label: "Buy", value: "Buy" },
  { label: "Sell", value: "Sell" },
] as const;
/** Options whose values are any text, as `.map` over a list of strings gives them. */
const anySides = ["Buy", "Sell"].map((side) => ({ label: side, value: side }));

interface Counterparty {
  readonly id: string;
  readonly name: string;
}
const search = async (): Promise<readonly Counterparty[]> => Promise.resolve([]);
const counterparty = {
  itemKey: (item: Counterparty) => item.id,
  itemLabel: (item: Counterparty) => item.name,
  label: "Counterparty",
  search,
} as const;

function built(...elements: readonly ReactElement[]): boolean {
  return elements.every((element) => isValidElement(element));
}

export { anySides, built, counterparty, fieldOf, sideOptions };
