/* A form that sends the version it opened on, as the README's "A stale version" builds it: an amendment of a trade,
 * whose API refuses with a 409 once another trader has amended it since. The form shows the API's words with "Load the
 * latest version", which loads the trade again and opens the form on it, so the next save sends the new version; a
 * save that succeeds opens it on the version saved. Everything from `amendment` to AmendTrade is the README's code, line
 * for line, with the stand-in client of amend-trade-api.ts in place of a generated one. */

import {
  Button,
  ErrorAlert,
  FieldGroup,
  FormPrice32Field,
  FormTimeField,
  QueryState,
  createQueryClient,
  errorsOnFields,
  httpStatus,
  isApiError,
  price32Schema,
  submitTo,
} from "@basis/ui";
import { useForm } from "@tanstack/react-form";
import { QueryClientProvider } from "@tanstack/react-query";
import type { FormFieldApi } from "@basis/ui";
import { useState } from "react";
import type { ReactElement } from "react";
import type { z } from "zod";

import { Section } from "#pages/section.tsx";

import { TradeAmendment, desk, useAmendTrade, useTrade } from "./amend-trade-api.ts";
import type { TradeDetail } from "./amend-trade-api.ts";

// The body's schema, with the price as FormPrice32Field holds it; `version` is a value the form holds and never shows.
const amendment = TradeAmendment.extend({ price: price32Schema() });

/** The form's values for `trade`: what it amends, and the version it amends. */
function amendmentOf(trade: TradeDetail): z.input<typeof amendment> {
  return { price: trade.price, settlement_time: trade.settlement_time, version: trade.version };
}

/** The price, typed in 32nds. */
function priceField(field: FormFieldApi<z.input<typeof amendment>["price"]>): ReactElement {
  return <FormPrice32Field field={field} label="Price" />;
}

/** The settlement time, in New York. */
function timeField(field: FormFieldApi<string>): ReactElement {
  return <FormTimeField field={field} label="Settlement time" />;
}

/** The form's failure in the API's words, a 422 on the fields aside, and after a 409 the latest version to load. */
function Refusal({
  error,
  onLoadLatest,
}: {
  readonly error: unknown;
  readonly onLoadLatest: () => void;
}): ReactElement {
  return (
    <ErrorAlert
      error={errorsOnFields(error, amendment) === undefined ? error : null}
      action={
        isApiError(error, httpStatus.conflict)
          ? { label: "Load the latest version", onClick: onLoadLatest }
          : undefined
      }
    />
  );
}

interface AmendTradeFormProps {
  /** The trade as the form opens on it. */
  readonly trade: TradeDetail;
  /** Loads the trade again, as it is now. */
  readonly loadLatest: () => Promise<TradeDetail | undefined>;
}

function AmendTradeForm({ trade, loadLatest }: AmendTradeFormProps): ReactElement {
  const amending = useAmendTrade({ mutation: { meta: { errorToast: false } } });
  const form = useForm({
    defaultValues: amendmentOf(trade),
    validators: {
      onChange: amendment,
      onSubmitAsync: submitTo(
        amendment,
        async (data) => {
          const saved = await amending.mutateAsync({ data, tradeId: trade.trade_id });
          form.reset(amendmentOf(saved.data));
        },
        { message: "The trade was not amended." },
      ),
    },
  });
  // On a 409, the trade as it is now, which the form opens on, so its next save sends the new version.
  const reload = async (): Promise<void> => {
    const latest = await loadLatest();
    if (latest !== undefined) {
      form.reset(amendmentOf(latest));
    }
    amending.reset();
  };
  return (
    <form
      noValidate
      aria-label="Amend trade"
      className="flex max-w-md flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        form.handleSubmit().catch(reportError);
      }}
    >
      <FieldGroup>
        <form.Field name="price">{priceField}</form.Field>
        <form.Field name="settlement_time">{timeField}</form.Field>
      </FieldGroup>
      <Refusal
        error={amending.error}
        onLoadLatest={() => {
          reload().catch(reportError);
        }}
      />
      <Button type="submit" className="self-start">
        Amend the trade
      </Button>
    </form>
  );
}

function AmendTrade({ tradeId }: { readonly tradeId: number }): ReactElement {
  const trade = useTrade(tradeId, { query: { select: (response) => response.data } });
  const loadLatest = async (): Promise<TradeDetail | undefined> => {
    const latest = await trade.refetch();
    return latest.data;
  };
  return (
    <QueryState query={trade}>
      {(opened) => <AmendTradeForm trade={opened} loadLatest={loadLatest} />}
    </QueryState>
  );
}

/** The section's query client, which BasisApp would give an app. */
const queryClient = createQueryClient();

/** The amendment, with a button that amends the trade as another trader would. */
function AmendTradeExample(): ReactElement {
  const [elsewhere, setElsewhere] = useState("");
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-4">
        <Button
          variant="outline"
          onClick={() => {
            desk.amendElsewhere();
            setElsewhere(`Another trader saved version ${String(desk.trade.version)}.`);
          }}
        >
          Another trader amends it
        </Button>
        <output className="text-sm text-muted-foreground">{elsewhere}</output>
      </div>
      <AmendTrade tradeId={desk.trade.trade_id} />
    </div>
  );
}

function AmendTradeSection(): ReactElement {
  return (
    <Section
      title="A form that sends its version"
      description="An amendment sent with the version of the trade it opened on. Once another trader has amended the trade, the API refuses with a 409: the form shows its words and Load the latest version, which opens the form on the trade as it is now, so the next save sends that version."
    >
      <QueryClientProvider client={queryClient}>
        <AmendTradeExample />
      </QueryClientProvider>
    </Section>
  );
}

export { AmendTradeExample, AmendTradeSection };
