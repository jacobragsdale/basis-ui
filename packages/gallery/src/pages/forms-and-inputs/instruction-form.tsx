/* A settlement instruction on TanStack Form, with a form field for every control the order ticket does not use: a side
 * on FormRadioField, a counterparty on FormEntityField, searched from its second character, books on
 * FormMultiSelectField, a price in 32nds on FormPrice32Field, a cut-off on FormTimeField, an accrual period on
 * FormDateRangeField, a statement month on FormMonthField, auto-confirm on FormSwitchField and a comment on
 * FormTextareaField. `submitTo` sends it through a
 * stand-in for the API, which answers a price above 101 with a 422 naming the price, and a cut-off after 15:00 with
 * one naming the cut-off; each lands on its field. */

import {
  Button,
  FieldGroup,
  FormDateRangeField,
  FormEntityField,
  FormMonthField,
  FormMultiSelectField,
  FormPrice32Field,
  FormRadioField,
  FormSwitchField,
  FormTextareaField,
  FormTimeField,
  createQueryClient,
  submitTo,
} from "@basis/ui";
import type { FormFieldApi } from "@basis/ui";
import { QueryClientProvider } from "@tanstack/react-query";
import { useForm } from "@tanstack/react-form";
import { useState } from "react";
import type { ReactElement } from "react";

import { Section } from "#pages/section.tsx";
import { exampleToday } from "#pages/numbers-and-dates/example-today.ts";

import {
  blankInstruction,
  bookOptions,
  counterparties,
  instructionSchema,
  sendToDesk,
  sideOptions,
} from "./instruction-schema.ts";
import type { Counterparty, Instruction, SentInstruction } from "./instruction-schema.ts";

/** The section's query client, which BasisApp would give an app, for the counterparty's search. */
const queryClient = createQueryClient();

/** The counterparties whose name holds the text, ignoring case. */
async function searchCounterparties(text: string): Promise<readonly Counterparty[]> {
  const wanted = text.toLowerCase();
  return Promise.resolve(
    counterparties.filter((counterparty) => counterparty.name.toLowerCase().includes(wanted)),
  );
}

/** The counterparty an id names, as a get by id would find it for a form opened on one. */
async function findCounterparty(id: string): Promise<Counterparty | null> {
  return Promise.resolve(counterparties.find((counterparty) => counterparty.id === id) ?? null);
}

interface InstructionFormProps {
  /** The form's values as it opens. */
  readonly start?: Instruction | undefined;
  /** Sends the parsed instruction; the stand-in for the API unless set. */
  readonly send?: ((instruction: SentInstruction) => Promise<unknown>) | undefined;
}

function sideField(field: FormFieldApi<Instruction["side"]>): ReactElement {
  return <FormRadioField field={field} label="Side" options={sideOptions} />;
}

function counterpartyField(field: FormFieldApi<string>): ReactElement {
  return (
    <FormEntityField
      field={field}
      label="Counterparty"
      search={searchCounterparties}
      itemKey={(item) => item.id}
      itemLabel={(item) => item.name}
      find={findCounterparty}
      placeholder="Search counterparties"
      minLength={2}
    />
  );
}

function booksField(field: FormFieldApi<Instruction["books"]>): ReactElement {
  return <FormMultiSelectField field={field} label="Books" options={bookOptions} noun="books" />;
}

function priceField(field: FormFieldApi<Instruction["price"]>): ReactElement {
  return <FormPrice32Field field={field} label="Price" placeholder="99-16" />;
}

function cutOffField(field: FormFieldApi<string>): ReactElement {
  return <FormTimeField field={field} label="Cut-off" step={15} />;
}

function periodField(field: FormFieldApi<Instruction["period"]>): ReactElement {
  return <FormDateRangeField field={field} label="Accrual period" nullable today={exampleToday} />;
}

function monthField(field: FormFieldApi<string>): ReactElement {
  return <FormMonthField field={field} label="Statement month" />;
}

function autoConfirmField(field: FormFieldApi<boolean>): ReactElement {
  return <FormSwitchField field={field} label="Auto-confirm" />;
}

function commentField(field: FormFieldApi<string | undefined>): ReactElement {
  return <FormTextareaField field={field} label="Comment" optional />;
}

/** The instruction, its fields, and the button that sends it. */
function InstructionForm({
  start = blankInstruction,
  send = sendToDesk,
}: InstructionFormProps): ReactElement {
  const [sent, setSent] = useState<string>();
  const form = useForm({
    defaultValues: start,
    onSubmit: () => {
      setSent("Sent to the desk.");
    },
    validators: { onChange: instructionSchema, onSubmitAsync: submitTo(instructionSchema, send) },
  });
  return (
    <QueryClientProvider client={queryClient}>
      <form
        noValidate
        aria-label="Settlement instruction"
        className="flex max-w-md flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          form.handleSubmit().catch(reportError);
        }}
      >
        <FieldGroup>
          <form.Field name="side">{sideField}</form.Field>
          <form.Field name="counterparty">{counterpartyField}</form.Field>
          <form.Field name="books">{booksField}</form.Field>
          <form.Field name="price">{priceField}</form.Field>
          <form.Field name="cutOff">{cutOffField}</form.Field>
          <form.Field name="period">{periodField}</form.Field>
          <form.Field name="month">{monthField}</form.Field>
          <form.Field name="autoConfirm">{autoConfirmField}</form.Field>
          <form.Field name="comment">{commentField}</form.Field>
        </FieldGroup>
        <div className="flex items-center gap-4">
          <Button type="submit">Send instruction</Button>
          <output className="text-sm text-muted-foreground">{sent}</output>
        </div>
      </form>
    </QueryClientProvider>
  );
}

function InstructionFormSection(): ReactElement {
  return (
    <Section
      title="Every form field on TanStack Form"
      description="A settlement instruction with a form field for each control: a radio group, an entity search, a multi-select, a price in 32nds, a time, a range of days, a month, a switch and a comment. A price above 101 or a cut-off after 15:00 comes back from the stand-in API as a 422 on its field."
    >
      <InstructionForm />
    </Section>
  );
}

export { InstructionForm, InstructionFormSection };
