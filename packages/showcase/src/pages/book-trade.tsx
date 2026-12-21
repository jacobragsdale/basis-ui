/* Book a trade: bond CUSIP, face and price with AmountInput, trade and settlement dates with DatePicker, validated by
 * the generated Zod schema, with typed confirmation before submitting. The desk's 422 lands on the fields it names. */

import {
  AmountInput,
  Button,
  DatePicker,
  ErrorAlert,
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FormErrorSummary,
  Input,
  NativeSelect,
  NativeSelectOption,
  Page,
  UnsavedChangesGuard,
  errorsOnFields,
  focusFirstInvalidField,
  submitTo,
  toast,
  useTelemetry,
} from "@basis/ui";
import type { SummaryFieldError } from "@basis/ui";
import { useForm, useSelector } from "@tanstack/react-form";
import { useSearch } from "@tanstack/react-router";
import { lazy, Suspense, useRef, useState } from "react";
import type { ReactElement } from "react";
import type { z } from "zod";

import { useBookTrade } from "#api/client.ts";
import { ticketErrors, ticketForm } from "./ticket.ts";

const TicketConfirmation = lazy(async () => {
  const { TicketConfirmation: dialog } = await import("./ticket-summary.tsx");
  return { default: dialog };
});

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

function fieldIssues(errors: readonly unknown[]): readonly { readonly message?: string }[] {
  return errors.flatMap((error) => {
    if (typeof error === "string") {
      return [{ message: error }];
    }
    if (typeof error === "object" && error !== null && "message" in error) {
      return [{ message: String(error.message) }];
    }
    return [];
  });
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

function TicketFields({ form }: { readonly form: ReturnType<typeof useTicketForm> }): ReactElement {
  return (
    <FieldGroup>
      <form.Field name="cusip">
        {(field) => {
          const errors = fieldIssues(field.state.meta.errors);
          const invalid = field.state.meta.isTouched && errors.length > 0;
          return (
            <Field data-invalid={invalid || undefined}>
              <FieldLabel htmlFor="ticket-cusip">Bond</FieldLabel>
              <Input
                id="ticket-cusip"
                name={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => {
                  field.handleChange(event.target.value);
                }}
                placeholder="ATL000A02"
                aria-invalid={invalid || undefined}
              />
              <FieldDescription>Its CUSIP, such as ATL000A02.</FieldDescription>
              {invalid ? <FieldError errors={errors} /> : null}
            </Field>
          );
        }}
      </form.Field>
      <form.Field name="side">
        {(field) => (
          <Field>
            <FieldLabel htmlFor="ticket-side">Side</FieldLabel>
            <NativeSelect
              id="ticket-side"
              name={field.name}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => {
                field.handleChange(event.target.value === "Sell" ? "Sell" : "Buy");
              }}
            >
              <NativeSelectOption value="Buy">Buy</NativeSelectOption>
              <NativeSelectOption value="Sell">Sell</NativeSelectOption>
            </NativeSelect>
          </Field>
        )}
      </form.Field>
      <form.Field name="face">
        {(field) => {
          const errors = fieldIssues(field.state.meta.errors);
          const invalid = field.state.meta.isTouched && errors.length > 0;
          return (
            <Field data-invalid={invalid || undefined}>
              <FieldLabel htmlFor="ticket-face">Face</FieldLabel>
              <AmountInput
                id="ticket-face"
                name={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onValueChange={(value) => {
                  field.handleChange(value);
                }}
                errors={invalid ? errors : undefined}
                aria-invalid={invalid || undefined}
              />
              <FieldDescription>Such as 5mm or 5,000,000.</FieldDescription>
            </Field>
          );
        }}
      </form.Field>
      <form.Field name="price">
        {(field) => {
          const errors = fieldIssues(field.state.meta.errors);
          const invalid = field.state.meta.isTouched && errors.length > 0;
          return (
            <Field data-invalid={invalid || undefined}>
              <FieldLabel htmlFor="ticket-price">Price</FieldLabel>
              <AmountInput
                id="ticket-price"
                name={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onValueChange={(value) => {
                  field.handleChange(value);
                }}
                errors={invalid ? errors : undefined}
                aria-invalid={invalid || undefined}
              />
              <FieldDescription>Per 100 of face, such as 99.1875.</FieldDescription>
            </Field>
          );
        }}
      </form.Field>
      <form.Field name="trade_date">
        {(field) => {
          const errors = fieldIssues(field.state.meta.errors);
          const invalid = field.state.meta.isTouched && errors.length > 0;
          return (
            <Field data-invalid={invalid || undefined}>
              <FieldLabel htmlFor="ticket-trade-date">Trade date</FieldLabel>
              <DatePicker
                id="ticket-trade-date"
                name={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onValueChange={(value) => {
                  field.handleChange(value ?? "");
                }}
                aria-invalid={invalid || undefined}
              />
              {invalid ? <FieldError errors={errors} /> : null}
            </Field>
          );
        }}
      </form.Field>
      <form.Field name="settle_date">
        {(field) => {
          const errors = fieldIssues(field.state.meta.errors);
          const invalid = field.state.meta.isTouched && errors.length > 0;
          return (
            <Field data-invalid={invalid || undefined}>
              <FieldLabel htmlFor="ticket-settle-date">Settlement date</FieldLabel>
              <DatePicker
                id="ticket-settle-date"
                name={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onValueChange={(value) => {
                  field.handleChange(value ?? "");
                }}
                aria-invalid={invalid || undefined}
              />
              {invalid ? <FieldError errors={errors} /> : null}
            </Field>
          );
        }}
      </form.Field>
      <form.Field name="book">
        {(field) => (
          <Field>
            <FieldLabel htmlFor="ticket-book">Book</FieldLabel>
            <NativeSelect
              id="ticket-book"
              name={field.name}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => {
                field.handleChange(event.target.value);
              }}
            >
              {["Credit", "Rates", "Macro"].map((book) => (
                <NativeSelectOption key={book} value={book}>
                  {book}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
        )}
      </form.Field>
      <form.Field name="counterparty">
        {(field) => {
          const errors = fieldIssues(field.state.meta.errors);
          const invalid = field.state.meta.isTouched && errors.length > 0;
          return (
            <Field data-invalid={invalid || undefined}>
              <FieldLabel htmlFor="ticket-counterparty">Counterparty</FieldLabel>
              <Input
                id="ticket-counterparty"
                name={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => {
                  field.handleChange(event.target.value);
                }}
                placeholder="Northwind Securities"
                aria-invalid={invalid || undefined}
              />
              {invalid ? <FieldError errors={errors} /> : null}
            </Field>
          );
        }}
      </form.Field>
    </FieldGroup>
  );
}

function BookTradePage(): ReactElement {
  const telemetry = useTelemetry();
  const report = (error: unknown): void => {
    telemetry.error(error, { source: "book-trade" });
  };
  const { cusip: initialCusip } = useSearch({ from: "/book" });
  const booking = useBooking();
  const form = useTicketForm(booking, initialCusip);
  const formRef = useRef<HTMLFormElement>(null);
  const [confirming, setConfirming] = useState<boolean>();
  const [summaryErrors, setSummaryErrors] = useState<readonly SummaryFieldError[]>([]);
  const values = useSelector(form.store, (state) => state.values);
  const dirty = useSelector(form.store, (state) => state.isDirty && !state.isSubmitSuccessful);
  /** Asks for the CUSIP only of a ticket the schema accepts; otherwise every field shows its error, as a submit
   * would show it. */
  const handleReview = async (): Promise<void> => {
    const issues = ticketErrors(form.state.values);
    setSummaryErrors(issues);
    if (issues.length === 0) {
      setConfirming(true);
      return;
    }
    await form.validate("change");
    await form.validateAllFields("change");
    focusFirstInvalidField(formRef.current ?? document);
  };
  return (
    <Page
      title="Book a trade"
      description="A bond trade for the desk's checks: the desk answers with what to fix."
    >
      <form
        ref={formRef}
        noValidate
        aria-label="Trade ticket"
        className="flex max-w-md flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          handleReview().catch(report);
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
            }}
          />
        </Suspense>
      )}
    </Page>
  );
}

export { BookTradePage };
