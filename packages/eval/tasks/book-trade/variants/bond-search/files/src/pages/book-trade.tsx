/* Book a trade: the bond, found by its CUSIP among the API's bonds and chosen from the search's popup, the desk and
 * side, and the face and yield read as traders type them, checked as they change by the schema orval generates, then
 * sent by the generated mutation. The desk's 422 lands on the fields it names. */

import {
  Button,
  ErrorAlert,
  FieldGroup,
  FormAmountField,
  FormSecurityField,
  FormSelectField,
  Page,
  amountSchema,
  errorsOnFields,
  parSuffixes,
  rateSuffixes,
  submitErrors,
  toast,
  useTelemetry,
} from "@basis/ui";
import type { SecuritySearch } from "@basis/ui";
import { useForm } from "@tanstack/react-form";
import type { ReactElement } from "react";
import type { z } from "zod";

import { TradeTicket, listBonds, useBookTrade } from "#api/client.ts";
import type { BondSummary } from "#api/client.ts";

/** The fields a 422's errors may name, as the request's body names them. */
const fieldNames = ["cusip", "desk", "side", "face", "rate"] as const;

const ticketForm = TradeTicket.extend({
  face: amountSchema(parSuffixes),
  rate: amountSchema(rateSuffixes),
});

const emptyTicket: z.input<typeof ticketForm> = {
  cusip: "",
  desk: "Rates",
  face: null,
  rate: null,
  side: "Buy",
};

/** The bonds the API lists whose CUSIP is the one typed. */
const searchBonds: SecuritySearch<BondSummary, "cusip"> = async (identifier, signal) => {
  const bonds = await listBonds({ signal });
  return bonds.data.filter((bond) => bond.cusip === identifier.value);
};

/** What `send` threw, or `null` once it succeeds. */
async function failureOf(send: () => Promise<unknown>): Promise<unknown> {
  try {
    await send();
    return null;
  } catch (error) {
    return error;
  }
}

function useBooking(): ReturnType<typeof useBookTrade> {
  return useBookTrade({
    mutation: {
      meta: { errorToast: false },
      onSuccess: ({ data: booked }) => {
        toast.add({ title: `Booked trade ${String(booked.trade_id)}`, type: "success" });
      },
    },
  });
}

function useTicketForm(booking: ReturnType<typeof useBookTrade>) {
  return useForm({
    defaultValues: emptyTicket,
    validators: {
      onChange: ticketForm,
      onSubmitAsync: async ({ value }) => {
        const data = ticketForm.parse(value);
        const failure = await failureOf(async () => booking.mutateAsync({ data }));
        return failure === null
          ? undefined
          : submitErrors(failure, { fields: fieldNames, message: "The trade was not booked." });
      },
    },
  });
}

function TicketFields({ form }: { readonly form: ReturnType<typeof useTicketForm> }): ReactElement {
  return (
    <FieldGroup>
      <form.Field name="cusip">
        {(field) => (
          <FormSecurityField
            field={field}
            label="CUSIP"
            description="Type the CUSIP, then choose the bond."
            kinds={["cusip"]}
            search={searchBonds}
            itemKey={(bond) => bond.cusip}
            itemLabel={(bond) => `${bond.cusip} ${bond.issuer}`}
          />
        )}
      </form.Field>
      <form.Field name="desk">
        {(field) => (
          <FormSelectField
            field={field}
            label="Desk"
            options={(["Rates", "Credit", "Munis", "Agency"] as const).map((desk) => ({
              label: desk,
              value: desk,
            }))}
          />
        )}
      </form.Field>
      <form.Field name="side">
        {(field) => (
          <FormSelectField
            field={field}
            label="Side"
            options={[
              { label: "Buy", value: "Buy" },
              { label: "Sell", value: "Sell" },
            ]}
          />
        )}
      </form.Field>
      <form.Field name="face">
        {(field) => (
          <FormAmountField
            field={field}
            label="Face"
            description="Such as 5mm."
            suffixes={parSuffixes}
          />
        )}
      </form.Field>
      <form.Field name="rate">
        {(field) => (
          <FormAmountField
            field={field}
            label="Yield"
            description="Such as 4.25%."
            suffixes={rateSuffixes}
          />
        )}
      </form.Field>
    </FieldGroup>
  );
}

function BookTradePage(): ReactElement {
  const telemetry = useTelemetry();
  const booking = useBooking();
  const form = useTicketForm(booking);
  const report = (error: unknown): void => {
    telemetry.error(error, { source: "book-trade" });
  };
  return (
    <Page title="Book a trade" description="A trade for the desk's checks.">
      <form
        noValidate
        aria-label="Trade ticket"
        className="flex max-w-md flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          form.handleSubmit().catch(report);
        }}
      >
        <TicketFields form={form} />
        <ErrorAlert
          error={errorsOnFields(booking.error, fieldNames) === undefined ? booking.error : null}
        />
        <Button type="submit" disabled={booking.isPending} className="self-start">
          Book trade
        </Button>
      </form>
    </Page>
  );
}

export { BookTradePage };
