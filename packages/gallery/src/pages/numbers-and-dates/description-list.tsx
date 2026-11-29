/* DescriptionList on the numbers and dates page: a bond's terms, two columns of facts beside their terms, an order's
 * notes, each term above its value, and a trade's fields as a dense property grid. */

import { DateTime, DescriptionList, Money, Pct, Price32 } from "@basis/ui";
import type { ReactElement } from "react";

import { Section } from "#pages/section.tsx";

/** A trade's fields, for the dense property grid. */
const tradeFields = [
  { description: "T-20261128-0042", term: "Trade ID" },
  { description: "91282CRF0", term: "CUSIP" },
  { description: <Money value={5_000_000} currency="USD" />, term: "Par" },
  { description: <Price32 value={99.515625} />, term: "Price" },
  { description: <DateTime value="2026-11-28" />, term: "Trade date" },
  { description: <DateTime value="2026-11-30" />, term: "Settlement date" },
];

function DescriptionListSection(): ReactElement {
  return (
    <Section
      title="DescriptionList"
      description="A detail page's facts, each term in the muted colour beside its value, in one column or several, above it for long values, or with layout=grid as a dense property grid of aligned columns."
    >
      <DescriptionList
        aria-label="Bond terms"
        columns={2}
        className="max-w-3xl"
        items={[
          { description: "UST 4.125% 05/15/2036", term: "Security" },
          { description: <Pct value={0.04125} decimals={3} />, term: "Coupon" },
          { description: <DateTime value="2036-05-15" />, term: "Maturity" },
          { description: <Price32 value={99.515625} />, term: "Price" },
          {
            description: <Money value={42_000_000_000} currency="USD" abbreviate="B" />,
            term: "Outstanding",
          },
          { description: "30/360, semi-annual", term: "Convention" },
        ]}
      />
      <DescriptionList
        aria-label="Order notes"
        layout="above"
        className="max-w-md"
        items={[
          {
            description:
              "Allocated across three funds pro rata to their target weights, after the 4:00 p.m. close.",
            term: "Allocation",
          },
          { description: "Settles T+1 through the custodian's DVP account.", term: "Settlement" },
        ]}
      />
      <DescriptionList
        aria-label="Trade fields"
        layout="grid"
        columns={2}
        className="max-w-3xl"
        items={tradeFields}
      />
    </Section>
  );
}

export { DescriptionListSection };
