import { amountSchema } from "@basis/ui";
import type { SummaryFieldError } from "@basis/ui";
import { z } from "zod";
import { TradeTicket } from "#api/client.ts";

/** The ticket as the form holds it: the face and price are what AmountInput holds. Its shape names the fields a 422's
 * errors may land on. */
const ticketForm = TradeTicket.extend({ face: amountSchema(), price: amountSchema() });
const draftSchema = z.object({
  book: z.string(),
  counterparty: z.string(),
  cusip: z.string(),
  face: z.union([z.number(), z.string(), z.null()]),
  price: z.union([z.number(), z.string(), z.null()]),
  settle_date: z.string(),
  side: z.enum(["Buy", "Sell"]),
  trade_date: z.string(),
});
const fieldLabels: Readonly<Record<string, string>> = {
  book: "Book",
  counterparty: "Counterparty",
  cusip: "Bond",
  face: "Face",
  price: "Price",
  settle_date: "Settlement date",
  side: "Side",
  trade_date: "Trade date",
};

function ticketErrors(values: z.input<typeof ticketForm>): readonly SummaryFieldError[] {
  const parsed = ticketForm.safeParse(values);
  if (parsed.success) {
    return [];
  }
  return parsed.error.issues.map((issue) => {
    const name = String(issue.path[0] ?? "");
    return { label: fieldLabels[name] ?? name, message: issue.message, name };
  });
}

export { draftSchema, ticketErrors, ticketForm };
