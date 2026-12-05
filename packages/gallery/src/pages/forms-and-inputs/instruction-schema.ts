/* The settlement instruction's schema, as orval would generate it with the price's own, its options, the counterparties
 * the stand-in search knows, and the stand-in for the API, which refuses a price above 101 or a cut-off after 15:00
 * with a 422 naming the field, as basis's contract does. */

import { ApiError, price32Schema } from "@basis/ui";
import type { ValidationProblem } from "@basis/ui";
import { z } from "zod";

const sides = ["Buy", "Sell"] as const;
const books = ["rates", "agency", "credit"] as const;

const instructionSchema = z.object({
  autoConfirm: z.boolean(),
  books: z.array(z.enum(books)).min(1, "Choose at least one book."),
  comment: z.string().optional(),
  counterparty: z.string().min(1, "Choose a counterparty."),
  cutOff: z.iso.time("Enter a cut-off, such as 15:00."),
  month: z.string().regex(/^\d{4}-\d{2}$/u, "Choose a statement month."),
  period: z.object({ end: z.iso.date(), start: z.iso.date() }).nullable(),
  price: price32Schema(),
  side: z.enum(sides, "Choose a side."),
});

/** The form's values, as the schema takes them. */
type Instruction = z.input<typeof instructionSchema>;
/** What the form sends, as the schema gives it. */
type SentInstruction = z.output<typeof instructionSchema>;

interface Counterparty {
  readonly id: string;
  readonly name: string;
}

// Made-up counterparties, named as the repo's placeholders are.
const counterparties: readonly Counterparty[] = [
  { id: "cp-north", name: "Northwind Securities" },
  { id: "cp-sample", name: "Sample Capital Markets" },
  { id: "cp-example", name: "Example Clearing" },
];

const sideOptions = sides.map((side) => ({ label: side, value: side }));
const bookOptions = [
  { label: "Rates", value: "rates" },
  { label: "Agency", value: "agency" },
  { label: "Credit", value: "credit" },
] as const;

const blankInstruction: Instruction = {
  autoConfirm: false,
  books: [],
  counterparty: "",
  cutOff: "",
  month: "",
  period: null,
  price: null,
  side: "Buy",
};

/** The desk's limits, which the stand-in API holds the instruction to. */
const priceLimit = 101;
/** HTTP's status for a request the API understood but refuses, as a validation error. */
const unprocessable = 422;
const latestCutOff = Temporal.PlainTime.from("15:00");

/** A 422 naming `field` by its JSON Pointer, as basis's contract does. */
function refusal(field: string, detail: string): ApiError<ValidationProblem> {
  const problem: ValidationProblem = {
    errors: [{ detail, pointer: `#/${field}` }],
    status: unprocessable,
    title: "Unprocessable Content",
    type: "about:blank",
  };
  return new ApiError(unprocessable, problem, detail);
}

/** A stand-in for the API, which refuses a price above the desk's limit or a cut-off after its latest. */
async function sendToDesk(instruction: SentInstruction): Promise<void> {
  await Promise.resolve();
  if (instruction.price > priceLimit) {
    throw refusal("price", "Above the desk's limit of 101 for this bond.");
  }
  if (Temporal.PlainTime.compare(Temporal.PlainTime.from(instruction.cutOff), latestCutOff) > 0) {
    throw refusal("cutOff", "The desk's cut-off for same-day settlement is 15:00.");
  }
}

export {
  blankInstruction,
  bookOptions,
  counterparties,
  instructionSchema,
  sendToDesk,
  sideOptions,
};
export type { Counterparty, Instruction, SentInstruction };
