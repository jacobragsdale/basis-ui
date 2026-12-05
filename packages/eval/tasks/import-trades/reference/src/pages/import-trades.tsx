/* Import trades from a desk's CSV file: each row read by the ticket's schema, its face and yield as traders write them
 * and its CUSIP checked to its check digit, previewed with each problem beside its cell, then the good rows booked one
 * by one through the API, and what was booked and what the API refused said after. */

import {
  Alert,
  AlertDescription,
  AlertTitle,
  FileImport,
  Page,
  amountSchema,
  describeError,
  parSuffixes,
  rateSuffixes,
} from "@basis/ui";
import { parseCusip } from "@basis/ui/securities";
import { useState } from "react";
import type { ReactElement } from "react";
import { z } from "zod";

import { Desk, Side, useBookTrade } from "#api/client.ts";

const tradeRow = z.object({
  cusip: z.string().superRefine((text, context) => {
    const read = parseCusip(text);
    if (!read.ok) {
      context.addIssue({ code: "custom", message: read.reason });
    }
  }),
  desk: Desk,
  face: amountSchema(parSuffixes),
  side: Side,
  yield: amountSchema(rateSuffixes),
});

type TradeRow = z.output<typeof tradeRow>;

/** A row the API would not book, and its words for why. */
interface Refusal {
  readonly row: TradeRow;
  readonly reason: string;
}

interface Outcome {
  readonly booked: number;
  readonly refused: readonly Refusal[];
}

function trades(count: number): string {
  return count === 1 ? "1 trade" : `${String(count)} trades`;
}

/** Books each row through the API, and says how many it booked and which it refused. */
function useBooking(): (rows: readonly TradeRow[]) => Promise<Outcome> {
  const booking = useBookTrade({ mutation: { meta: { errorToast: false } } });
  return async (rows) => {
    const settled = await Promise.allSettled(
      rows.map(async (row) =>
        booking.mutateAsync({
          data: {
            cusip: row.cusip,
            desk: row.desk,
            face: row.face,
            rate: row.yield,
            side: row.side,
          },
        }),
      ),
    );
    const refused = settled.flatMap((outcome, index) => {
      const row = rows[index];
      if (outcome.status === "fulfilled" || row === undefined) {
        return [];
      }
      const said = describeError(outcome.reason);
      const fields = said.fields.map((field) => field.detail);
      return [{ reason: [said.detail ?? said.title, ...fields].join(" "), row }];
    });
    return { booked: rows.length - refused.length, refused };
  };
}

function Booked({ outcome }: { readonly outcome: Outcome }): ReactElement {
  return (
    <Alert variant={outcome.refused.length === 0 ? "default" : "destructive"}>
      <AlertTitle>{`Booked ${trades(outcome.booked)}`}</AlertTitle>
      <AlertDescription>
        {outcome.refused.length === 0 ? (
          "The API booked every good row."
        ) : (
          <ul>
            {outcome.refused.map(({ row, reason }) => (
              <li key={`${row.cusip} ${row.desk} ${String(row.face)}`}>
                {`${row.cusip}, ${row.desk} ${row.side}, refused: ${reason}`}
              </li>
            ))}
          </ul>
        )}
      </AlertDescription>
    </Alert>
  );
}

function ImportTradesPage(): ReactElement {
  const book = useBooking();
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  return (
    <Page
      title="Import trades"
      description="Book a desk's trades from a CSV file: its CUSIP, Desk, Side, Face and Yield columns."
    >
      {outcome === null ? null : <Booked outcome={outcome} />}
      <FileImport
        schema={tradeRow}
        headers={{ cusip: "CUSIP", desk: "Desk", face: "Face", side: "Side", yield: "Yield" }}
        onImport={async (rows) => {
          setOutcome(await book(rows));
        }}
      />
    </Page>
  );
}

export { ImportTradesPage };
