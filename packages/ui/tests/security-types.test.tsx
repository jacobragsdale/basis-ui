/* The securities' brands reach the app: `isCusip`, `isIsin` and `isSedol` are type guards, so a schema refined by one
 * parses to the brand, and SecurityPicker's `kinds` types what its search is handed. `vp check` type-checks this
 * file, so each `@ts-expect-error` is an assertion that the line does not compile. */

import { isValidElement } from "react";
import { describe, expect, expectTypeOf, test } from "vite-plus/test";
import { z } from "zod";

import { FormSecurityField } from "#components/form-security-field.tsx";
import { SecurityPicker } from "#components/security-picker.tsx";
import { isCusip, isIsin, isSedol } from "#securities/identifiers.ts";
import type { Cusip, Isin, Sedol } from "#securities/identifiers.ts";
import { parseSecurityIdentifier } from "#securities/security-identifier.ts";
import type { SecurityIdentifier, SecurityIdentifierOf } from "#securities/security-identifier.ts";

describe("the is checks", () => {
  test("give the brand to the text they pass, so a refined schema parses to it", () => {
    const ticket = z.object({
      cusip: z.string().refine(isCusip),
      isin: z.string().refine(isIsin),
      sedol: z.string().refine(isSedol),
    });
    const parsed = ticket.parse({ cusip: "91282CRF0", isin: "US91282CRF04", sedol: "0263494" });
    expectTypeOf(parsed).toEqualTypeOf<{ cusip: Cusip; isin: Isin; sedol: Sedol }>();
    const text: string = parsed.cusip;
    expect(text).toBe("91282CRF0");
    // @ts-expect-error -- an ISIN is not a CUSIP, though both are text.
    const cusip: Cusip = parsed.isin;
    expect(cusip).toBe("US91282CRF04");
  });
});

describe(parseSecurityIdentifier, () => {
  test("types the identifier as one of the kinds it reads", () => {
    const reading = parseSecurityIdentifier("91282CRF0", ["cusip"]);
    expectTypeOf(reading.ok ? reading.value : undefined).toEqualTypeOf<
      SecurityIdentifierOf<"cusip"> | undefined
    >();
    const any = parseSecurityIdentifier("91282CRF0");
    expectTypeOf(any.ok ? any.value : undefined).toEqualTypeOf<SecurityIdentifier | undefined>();
    expect(reading).toStrictEqual({ ok: true, value: { kind: "cusip", value: "91282CRF0" } });
  });
});

/** A search that takes only a CUSIP, as an API that finds bonds by CUSIP alone does. */
async function byCusip(identifier: SecurityIdentifierOf<"cusip">): Promise<readonly Cusip[]> {
  return Promise.resolve([identifier.value]);
}

const shown = { itemKey: String, itemLabel: String } as const;

describe("SecurityPicker's kinds", () => {
  test("hand the search only an identifier of those kinds", () => {
    const picker = (
      <SecurityPicker
        {...shown}
        kinds={["cusip"]}
        search={async (identifier) => {
          expectTypeOf(identifier.value).toEqualTypeOf<Cusip>();
          return byCusip(identifier);
        }}
      />
    );
    const field = {
      handleBlur: String,
      handleChange: String,
      name: "cusip",
      state: { meta: { errors: [], isTouched: false }, value: "" },
    };
    const formField = (
      <FormSecurityField {...shown} field={field} label="Bond" kinds={["cusip"]} search={byCusip} />
    );
    expect([isValidElement(picker), isValidElement(formField)]).toStrictEqual([true, true]);
  });

  test("refuse a search of one kind where the picker reads any", () => {
    // @ts-expect-error -- without `kinds` the picker reads an ISIN or a SEDOL too, which byCusip cannot take.
    const picker = <SecurityPicker {...shown} search={byCusip} />;
    // @ts-expect-error -- an ISIN is read too, which byCusip cannot take.
    const both = <SecurityPicker {...shown} kinds={["cusip", "isin"]} search={byCusip} />;
    expect([isValidElement(picker), isValidElement(both)]).toStrictEqual([true, true]);
  });
});
