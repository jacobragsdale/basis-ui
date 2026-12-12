/* Book a trade: the bond found by its CUSIP with SecurityPicker, the face and price read by AmountInput, the trade
 * date a business day by AsOfDatePicker, checked as it changes by the schema orval generates, then a typed
 * confirmation of the CUSIP before the generated mutation sends it. The desk's 422 lands on the fields it names. */

import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
  Button,
  ErrorAlert,
  FieldGroup,
  FormAmountField,
  FormDateField,
  FormErrorSummary,
  FormSecurityField,
  FormSelectField,
  FormTextField,
  Page,
  UnsavedChangesGuard,
  errorsOnFields,
  focusFirstInvalidField,
  submitTo,
  toast,
  useFormDraft,
  useTelemetry,
} from "@basis/ui";
import type { SecurityIdentifierOf, SummaryFieldError } from "@basis/ui";
import { useForm, useSelector } from "@tanstack/react-form";
import { useSearch } from "@tanstack/react-router";
import { lazy, Suspense, useRef, useState } from "react";
import type { ReactElement } from "react";
import type { z } from "zod";

import { securities, useBookTrade } from "#api/client.ts";
import type { Security } from "#api/client.ts";
import { draftSchema, ticketErrors, ticketForm } from "./ticket.ts";

const TicketConfirmation = lazy(async () => {
  const { TicketConfirmation: dialog } = await import("./ticket-summary.tsx");
  return { default: dialog };
});

const maxSoftFace = 25_000_000;
const minSoftPrice = 50;
const maxSoftPrice = 150;

function warnFace(value: number): string | undefined {
  return value > maxSoftFace ? "Face exceeds $25M desk soft limit; double-check size." : undefined;
}

function warnPrice(value: number): string | undefined {
  return value < minSoftPrice || value > maxSoftPrice
    ? "Price is outside the 50–150 typical range; verify before booking."
    : undefined;
}

const emptyTicket: z.input<typeof ticketForm> = {
  book: "Credit",
  counterparty: "",
  cusip: "",
  face: null,
  price: null,
  settle_date: "",
  side: "Buy",
  trade_date: "2026-10-30",
};

/** The bonds a CUSIP names: the picker takes CUSIPs alone, so the search is handed one. */
async function search(
  identifier: SecurityIdentifierOf<"cusip">,
  signal: AbortSignal,
): Promise<readonly Security[]> {
  const found = await securities({ id: identifier.value }, { signal });
  return found.data;
}

function useBooking(): ReturnType<typeof useBookTrade> {
  const telemetry = useTelemetry();
  return useBookTrade({
    mutation: {
      meta: { errorToast: false },
      onSuccess: ({ data: booked }) => {
        toast.add({ title: `Booked trade ${String(booked.trade_id)}`, type: "success" });
        telemetry.event("trade.booked", { trade: booked.trade_id });
      },
    },
  });
}

function useTicketForm(booking: ReturnType<typeof useBookTrade>, initialCusip?: string) {
  return useForm({
    defaultValues: {
      ...emptyTicket,
      ...(initialCusip === undefined ? {} : { cusip: initialCusip }),
    },
    validators: {
      onChange: ticketForm,
      onSubmitAsync: submitTo(ticketForm, async (data) => booking.mutateAsync({ data }), {
        message: "The trade was not booked.",
      }),
    },
  });
}

function useTicket(initialCusip?: string): {
  readonly form: ReturnType<typeof useTicketForm>;
  readonly booking: ReturnType<typeof useBookTrade>;
} {
  const booking = useBooking();
  return { booking, form: useTicketForm(booking, initialCusip) };
}

function TicketFields({ form }: { readonly form: ReturnType<typeof useTicketForm> }): ReactElement {
  return (
    <FieldGroup>
      <form.Field name="cusip">
        {(field) => (
          <FormSecurityField
            field={field}
            label="Bond"
            description="Its CUSIP, such as ATL000A02."
            itemKey={(security) => security.cusip}
            itemLabel={(security) => security.description}
            kinds={["cusip"]}
            search={search}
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
            description="Such as 5mm or 5,000,000."
            warn={warnFace}
          />
        )}
      </form.Field>
      <form.Field name="price">
        {(field) => (
          <FormAmountField
            field={field}
            label="Price"
            description="Per 100 of face, such as 99.1875."
            warn={warnPrice}
          />
        )}
      </form.Field>
      <form.Field name="trade_date">
        {(field) => <FormDateField asOf field={field} label="Trade date" />}
      </form.Field>
      <form.Field name="settle_date">
        {(field) => <FormDateField field={field} label="Settlement date" />}
      </form.Field>
      <form.Field name="book">
        {(field) => (
          <FormSelectField
            field={field}
            label="Book"
            options={["Credit", "Rates", "Macro"].map((book) => ({ label: book, value: book }))}
          />
        )}
      </form.Field>
      <form.Field name="counterparty">
        {(field) => (
          <FormTextField field={field} label="Counterparty" placeholder="Northwind Securities" />
        )}
      </form.Field>
    </FieldGroup>
  );
}

function BookTradePage(): ReactElement {
  const { cusip: initialCusip } = useSearch({ from: "/book" });
  const { booking, form } = useTicket(initialCusip);
  const formRef = useRef<HTMLFormElement>(null);
  const [confirming, setConfirming] = useState<boolean>();
  const [summaryErrors, setSummaryErrors] = useState<readonly SummaryFieldError[]>([]);
  const values = useSelector(form.store, (state) => state.values);
  const dirty = useSelector(form.store, (state) => state.isDirty && !state.isSubmitSuccessful);
  const draft = useFormDraft({
    dirty,
    key: "showcase.book-trade.draft",
    parse: (raw) => draftSchema.safeParse(raw).data,
    values,
  });
  const handleReview = (): void => {
    const issues = ticketErrors(form.state.values);
    if (issues.length > 0) {
      setSummaryErrors(issues);
      form.validateAllFields("change").catch(() => {
        /* Field errors are shown in the summary. */
      });
      focusFirstInvalidField(formRef.current ?? document);
      return;
    }
    setSummaryErrors([]);
    setConfirming(true);
  };
  return (
    <Page
      title="Book a trade"
      description="A bond trade for the desk's checks: the desk answers with what to fix."
    >
      {draft.hasDraft ? (
        <Alert variant="info" className="max-w-md">
          <AlertTitle>Unsaved ticket draft found</AlertTitle>
          <AlertDescription>
            Restore the values from your previous session or discard them.
          </AlertDescription>
          <AlertAction>
            <Button
              size="xs"
              variant="outline"
              onClick={() => {
                const saved = draft.restore();
                if (saved !== undefined) {
                  // These are unsaved edits. A reset makes them the form's clean defaults.
                  form.setFieldValue("book", saved.book);
                  form.setFieldValue("counterparty", saved.counterparty);
                  form.setFieldValue("cusip", saved.cusip);
                  form.setFieldValue("face", saved.face);
                  form.setFieldValue("price", saved.price);
                  form.setFieldValue("settle_date", saved.settle_date);
                  form.setFieldValue("side", saved.side);
                  form.setFieldValue("trade_date", saved.trade_date);
                }
              }}
            >
              Restore
            </Button>
            <Button
              size="xs"
              variant="ghost"
              onClick={() => {
                draft.discard();
              }}
            >
              Discard
            </Button>
          </AlertAction>
        </Alert>
      ) : null}
      <form
        ref={formRef}
        noValidate
        aria-label="Trade ticket"
        className="flex max-w-md flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          handleReview();
        }}
      >
        <UnsavedChangesGuard when={dirty} />
        <FormErrorSummary errors={summaryErrors} />
        <TicketFields form={form} />
        <ErrorAlert
          error={errorsOnFields(booking.error, ticketForm) === undefined ? booking.error : null}
        />
        <Button type="submit" pending={booking.isPending} className="self-start">
          Book trade
        </Button>
      </form>
      {confirming === undefined ? null : (
        <Suspense>
          <TicketConfirmation
            values={values}
            open={confirming}
            onOpenChange={setConfirming}
            onConfirm={async () => {
              await form.handleSubmit();
              if (form.state.isSubmitSuccessful) {
                draft.discard();
              }
            }}
          />
        </Suspense>
      )}
    </Page>
  );
}

export { BookTradePage };
