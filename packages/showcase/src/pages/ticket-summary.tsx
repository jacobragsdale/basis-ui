import { DescriptionList, Money, Num, TypedConfirmDialog } from "@basis/ui";
import type { ReactElement } from "react";
import type { z } from "zod";

import type { draftSchema } from "./ticket.ts";

function TicketSummary({ values }: { readonly values: z.input<typeof draftSchema> }): ReactElement {
  const face = typeof values.face === "number" ? values.face : null;
  const price = typeof values.price === "number" ? values.price : null;
  return (
    <DescriptionList
      columns={2}
      items={[
        { term: "Side", description: values.side },
        { term: "Bond", description: values.cusip },
        { term: "Face", description: <Money value={face} decimals={0} /> },
        { term: "Price", description: <Num value={price} decimals={4} /> },
        { term: "Book", description: values.book },
        { term: "Counterparty", description: values.counterparty || "—" },
        { term: "Trade date", description: values.trade_date || "—" },
        { term: "Settlement", description: values.settle_date || "—" },
      ]}
    />
  );
}

function TicketConfirmation({
  values,
  open,
  onOpenChange,
  onConfirm,
}: {
  readonly values: z.input<typeof draftSchema>;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onConfirm: () => Promise<void>;
}): ReactElement {
  return (
    <TypedConfirmDialog
      actionLabel="Book trade"
      confirmText={values.cusip}
      description="The trade goes to the desk's checks, then to settlement. Type the bond's CUSIP to book it."
      onConfirm={onConfirm}
      onOpenChange={onOpenChange}
      open={open}
      summary={<TicketSummary values={values} />}
      title={`Book ${values.side} in ${values.cusip === "" ? "no bond yet" : values.cusip}?`}
      variant="default"
    />
  );
}

export { TicketConfirmation };
