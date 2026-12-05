/* One trade, and its amendment in a modal dialog over it: the price in 32nds, the settlement time and the
 * counterparty, found by name through the API, sent together with the version the trader opened. A 422 lands on the
 * fields it names; a 409, the trade changed by someone else since, offers the latest version, which the form opens on
 * afresh. */

import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DescriptionList,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  ErrorAlert,
  FieldGroup,
  FormEntityField,
  FormPrice32Field,
  FormTimeField,
  Formatted,
  Page,
  Skeleton,
  describeError,
  errorsOnFields,
  isApiError,
  price32Schema,
  submitTo,
  toast,
  useTelemetry,
} from "@basis/ui";
import { useForm } from "@tanstack/react-form";
import { useParams } from "@tanstack/react-router";
import type { ReactElement } from "react";
import type { z } from "zod";

import {
  TradeAmendment,
  counterparty,
  displayFormats,
  searchCounterparties,
  useAmendTrade,
  useTrade,
} from "#api/client.ts";
import type { Counterparty, TradeDetail } from "#api/client.ts";

const amendmentForm = TradeAmendment.extend({ price: price32Schema() });

const formats = displayFormats.TradeDetail;

const statusConflict = 409;

async function findCounterparties(
  text: string,
  signal: AbortSignal,
): Promise<readonly Counterparty[]> {
  const found = await searchCounterparties({ search: text }, { signal });
  return found.data;
}

async function findCounterparty(id: string, signal: AbortSignal): Promise<Counterparty | null> {
  const found = await counterparty(id, { signal });
  return found.data;
}

function Terms({ trade }: { readonly trade: TradeDetail }): ReactElement {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{`${trade.issuer} ${trade.cusip}`}</CardTitle>
      </CardHeader>
      <CardContent>
        <DescriptionList
          columns={3}
          items={[
            { description: trade.desk, term: "Desk" },
            { description: trade.side, term: "Side" },
            { description: <Formatted value={trade.face} format={formats.face} />, term: "Face" },
            { description: trade.trade_date, term: "Trade date" },
            { description: trade.settlement_date, term: "Settles" },
            { description: trade.status, term: "Status" },
          ]}
        />
      </CardContent>
    </Card>
  );
}

function useAmendmentForm(trade: TradeDetail, amend: ReturnType<typeof useAmendTrade>) {
  const opened: z.input<typeof amendmentForm> = {
    counterparty_id: trade.counterparty_id,
    price: trade.price,
    settlement_time: trade.settlement_time,
    version: trade.version,
  };
  return useForm({
    defaultValues: opened,
    validators: {
      onChange: amendmentForm,
      onSubmitAsync: submitTo(
        amendmentForm,
        async (data) => amend.mutateAsync({ data, tradeId: trade.trade_id }),
        { message: "The trade was not amended." },
      ),
    },
  });
}

/** What the API said when the trade had changed since it was opened, with the way to load it again. */
function Changed({
  error,
  onReload,
}: {
  readonly error: unknown;
  readonly onReload: () => void;
}): ReactElement {
  const said = describeError(error);
  return (
    <Alert variant="destructive">
      <AlertTitle>{said.title}</AlertTitle>
      <AlertDescription>{said.detail}</AlertDescription>
      <AlertAction>
        <Button variant="outline" size="sm" onClick={onReload}>
          Load the latest version
        </Button>
      </AlertAction>
    </Alert>
  );
}

function AmendmentForm({
  trade,
  onReload,
}: {
  readonly trade: TradeDetail;
  readonly onReload: () => void;
}): ReactElement {
  const telemetry = useTelemetry();
  const amend = useAmendTrade({
    mutation: {
      meta: { errorToast: false },
      onSuccess: ({ data }) => {
        toast.add({ title: `Amended trade ${String(data.trade_id)}`, type: "success" });
      },
    },
  });
  const form = useAmendmentForm(trade, amend);
  const changed = isApiError(amend.error) && amend.error.status === statusConflict;
  const report = (error: unknown): void => {
    telemetry.error(error, { source: "amend-trade" });
  };
  return (
    <form
      noValidate
      aria-label="Amendment"
      className="flex max-w-md flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        form.handleSubmit().catch(report);
      }}
    >
      <FieldGroup>
        <form.Field name="price">
          {(field) => (
            <FormPrice32Field field={field} label="Price" description="In 32nds, such as 99-16+." />
          )}
        </form.Field>
        <form.Field name="settlement_time">
          {(field) => (
            <FormTimeField field={field} label="Settlement time" description="New York time." />
          )}
        </form.Field>
        <form.Field name="counterparty_id">
          {(field) => (
            <FormEntityField
              field={field}
              label="Counterparty"
              description="Search by name."
              search={findCounterparties}
              find={findCounterparty}
              itemKey={(found) => found.counterparty_id}
              itemLabel={(found) => found.name}
            />
          )}
        </form.Field>
      </FieldGroup>
      {changed ? (
        <Changed error={amend.error} onReload={onReload} />
      ) : (
        <ErrorAlert
          error={errorsOnFields(amend.error, amendmentForm) === undefined ? amend.error : null}
        />
      )}
      <Button type="submit" disabled={amend.isPending} className="self-start">
        Save amendment
      </Button>
    </form>
  );
}

function TradePage(): ReactElement {
  const { tradeId } = useParams({ from: "/trades/$tradeId" });
  const trade = useTrade(Number(tradeId));
  const telemetry = useTelemetry();
  const report = (error: unknown): void => {
    telemetry.error(error, { source: "trade" });
  };
  const reload = (): void => {
    trade.refetch().catch(report);
  };
  const shown = trade.data?.data;
  return (
    <Page title={`Trade ${tradeId}`} breadcrumb={tradeId}>
      <ErrorAlert error={trade.error} onRetry={reload} />
      {trade.isPending ? <Skeleton className="h-32 w-full" /> : null}
      {shown === undefined ? null : (
        <>
          <Terms trade={shown} />
          <Dialog open>
            <DialogContent showCloseButton={false}>
              <DialogHeader>
                <DialogTitle>{`Amend trade ${tradeId}`}</DialogTitle>
              </DialogHeader>
              <AmendmentForm key={shown.version} trade={shown} onReload={reload} />
            </DialogContent>
          </Dialog>
        </>
      )}
    </Page>
  );
}

export { TradePage };
