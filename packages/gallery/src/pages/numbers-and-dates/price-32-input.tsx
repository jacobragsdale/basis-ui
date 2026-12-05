/* Price32Input: a Treasury price typed in 32nds, as a decimal or as a bare handle, echoed as the decimal it read and
 * shown in 32nds once the field is left; and one in the compact size with a price set. */

import { Field, FieldDescription, FieldGroup, FieldLabel, Price32Input } from "@basis/ui";
import type { ReactElement } from "react";

import { Section } from "#pages/section.tsx";

function Price32InputSection(): ReactElement {
  return (
    <Section
      title="Price32Input"
      description="A Treasury price typed in 32nds, 99-16, 99-16+ or 99-162, as a decimal, 99.5, or as a handle, 99: it echoes the decimal it read, shows the price in 32nds once left, and refuses a decimal between two eighths of a 32nd with the nearest."
    >
      <FieldGroup className="max-w-sm">
        <Field>
          <FieldLabel htmlFor="price-32-bid">Bid</FieldLabel>
          <FieldDescription id="price-32-bid-description">
            Type 99-16+, 99.515625 or 99; it shows in 32nds once left.
          </FieldDescription>
          <Price32Input
            id="price-32-bid"
            placeholder="99-16"
            aria-describedby="price-32-bid-description"
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="price-32-offer">Offer</FieldLabel>
          <Price32Input id="price-32-offer" size="sm" defaultValue={99.5078125} />
        </Field>
      </FieldGroup>
    </Section>
  );
}

export { Price32InputSection };
