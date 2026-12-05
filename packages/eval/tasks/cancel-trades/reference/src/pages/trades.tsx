/* Every trade the desks booked, in a table filtered by desk and side, each number shown by its display format. The
 * trades ticked are cancelled together once the trader confirms how many: each through the API, so one it refuses,
 * as a settled trade, stays on the list with the API's reason beside its name, and the rest drop off once the list
 * is fetched again. */

import {
  Alert,
  AlertDescription,
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertTitle,
  DataTable,
  FilterBar,
  Page,
  describeError,
  toast,
  useFilters,
  useTelemetry,
} from "@basis/ui";
import type { DataTableColumn } from "@basis/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { ReactElement } from "react";

import {
  displayFormats,
  getListTradesQueryKey,
  useCancelTrade,
  useListTrades,
} from "#api/client.ts";
import type { Trade } from "#api/client.ts";

import { tradeFilters } from "./trade-filters.ts";

const formats = displayFormats.Trade;

const columns: readonly DataTableColumn<Trade>[] = [
  { header: "Trade", id: "trade_id", identifier: true, value: (row) => String(row.trade_id) },
  { header: "Trade date", id: "trade_date", value: (row) => row.trade_date },
  { header: "Desk", id: "desk", value: (row) => row.desk },
  { header: "Side", id: "side", value: (row) => row.side },
  { header: "CUSIP", id: "cusip", identifier: true, value: (row) => row.cusip },
  { header: "Issuer", id: "issuer", value: (row) => row.issuer },
  {
    format: formats.face,
    header: "Face",
    id: "face",
    value: (row) => row.face,
    variant: "numeric",
  },
  {
    format: formats.price,
    header: "Price",
    id: "price",
    value: (row) => row.price,
    variant: "numeric",
  },
  { header: "Status", id: "status", value: (row) => row.status },
];

/** A trade the API would not cancel, and the API's words for why. */
interface Refusal {
  readonly trade: Trade;
  readonly reason: string;
}

function tradeName(trade: Trade): string {
  return `Trade ${String(trade.trade_id)}, ${trade.issuer} ${trade.cusip}`;
}

function plural(count: number): string {
  return count === 1 ? "1 trade" : `${String(count)} trades`;
}

/** Cancels each trade through the API, and gives those it refused with the reason. */
function useCancelling(): (trades: readonly Trade[]) => Promise<readonly Refusal[]> {
  const cancel = useCancelTrade({ mutation: { meta: { errorToast: false } } });
  const queryClient = useQueryClient();
  return async (trades) => {
    const settled = await Promise.allSettled(
      trades.map(async (trade) => cancel.mutateAsync({ tradeId: trade.trade_id })),
    );
    await queryClient.invalidateQueries({ queryKey: getListTradesQueryKey() });
    return settled.flatMap((outcome, index) => {
      const trade = trades[index];
      if (outcome.status === "fulfilled" || trade === undefined) {
        return [];
      }
      const said = describeError(outcome.reason);
      return [{ reason: said.detail ?? said.title, trade }];
    });
  };
}

function Refused({ refusals }: { readonly refusals: readonly Refusal[] }): ReactElement | null {
  if (refusals.length === 0) {
    return null;
  }
  return (
    <Alert variant="destructive">
      <AlertTitle>{`${plural(refusals.length)} not cancelled`}</AlertTitle>
      <AlertDescription>
        <ul>
          {refusals.map(({ trade, reason }) => (
            <li key={trade.trade_id}>{`${tradeName(trade)}: ${reason}`}</li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  );
}

function ConfirmCancel({
  trades,
  onClose,
  onConfirm,
}: {
  readonly trades: readonly Trade[];
  readonly onClose: () => void;
  readonly onConfirm: () => void;
}): ReactElement {
  return (
    <AlertDialog
      open={trades.length > 0}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{`Cancel ${plural(trades.length)}?`}</AlertDialogTitle>
          <AlertDialogDescription>
            A cancelled trade cannot be booked again. A trade that has settled stays as it is.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep them</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onConfirm}>
            {`Cancel ${plural(trades.length)}`}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function TradesPage(): ReactElement {
  const trades = useListTrades();
  const filters = useFilters(tradeFilters);
  const telemetry = useTelemetry();
  const cancelAll = useCancelling();
  const [asked, setAsked] = useState<readonly Trade[]>([]);
  const [refusals, setRefusals] = useState<readonly Refusal[]>([]);
  const report = (error: unknown): void => {
    telemetry.error(error, { source: "trades" });
  };
  const cancelChosen = async (chosen: readonly Trade[]): Promise<void> => {
    const refused = await cancelAll(chosen);
    setRefusals(refused);
    const done = chosen.length - refused.length;
    if (done > 0) {
      toast.add({ title: `Cancelled ${plural(done)}`, type: "success" });
    }
  };
  const confirm = (): void => {
    const chosen = asked;
    setAsked([]);
    cancelChosen(chosen).catch(report);
  };
  return (
    <Page title="Trades" description="Every trade the desks booked this week.">
      <FilterBar filters={filters} />
      <Refused refusals={refusals} />
      <DataTable
        label="Trades"
        columns={columns}
        data={trades.data?.data}
        getRowId={(row) => String(row.trade_id)}
        loading={trades.isPending}
        error={trades.error}
        onRetry={() => {
          trades.refetch().catch(report);
        }}
        filterBy={{
          fields: { desk: (row) => row.desk, side: (row) => row.side },
          filters: tradeFilters,
          values: filters.values,
        }}
        selectable
        rowLabel={(row) => tradeName(row)}
        selectionActions={(rows) => [
          {
            label: `Cancel ${plural(rows.length)}`,
            onSelect: () => {
              setAsked(rows);
            },
            variant: "destructive",
          },
        ]}
      />
      <ConfirmCancel
        trades={asked}
        onClose={() => {
          setAsked([]);
        }}
        onConfirm={confirm}
      />
    </Page>
  );
}

export { TradesPage };
