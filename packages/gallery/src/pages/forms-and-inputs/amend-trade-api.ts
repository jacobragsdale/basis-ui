/* The stand-in for the API the amendment form sends to, shaped as orval generates a client, so the form's code is the
 * README's ("A stale version"): `TradeAmendment`, the body's schema, and `useTrade` and `useAmendTrade`, whose
 * responses are `{ data, status, headers }`. Its desk holds one trade and refuses an amendment that names any version
 * but the latest with a 409, as an API does when another trader amended the trade since the form opened. */

import { ApiError, httpStatus } from "@basis/ui";
import type { ErrorType, Problem } from "@basis/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { UseMutationResult, UseQueryResult } from "@tanstack/react-query";
import { z } from "zod";

/** The trade as the API answers it. */
interface TradeDetail {
  readonly trade_id: number;
  readonly price: number;
  readonly settlement_time: string;
  readonly version: number;
}

/** An amendment's body as orval generates its schema: the new values, and the version they amend. */
const TradeAmendment = z.object({
  price: z.number(),
  settlement_time: z.iso.time(),
  version: z.number().int(),
});

type Amendment = z.output<typeof TradeAmendment>;

/** A response as a generated hook returns it. */
interface Answer<TData> {
  readonly data: TData;
  readonly status: number;
  readonly headers: Headers;
}

const ok = 200;

/** The trade as the desk opens: version 3, as another desk left it. */
const opened: TradeDetail = { price: 99.5, settlement_time: "15:00", trade_id: 4002, version: 3 };

/** A 32nd of a point, the step another trader moves the price by. */
const thirtySecond = 0.03125;

/** The desk behind the stand-in API: its trade, each amendment sent to it, and another trader's hand on the trade. */
class StandInDesk {
  public trade: TradeDetail = opened;
  public readonly sent: Amendment[] = [];

  /** Puts the trade back as it opened, with nothing sent. */
  public reset(): void {
    this.trade = opened;
    this.sent.length = 0;
  }

  /** Another trader amends the trade, so it moves on a version behind the form's back. */
  public amendElsewhere(): void {
    this.trade = {
      ...this.trade,
      price: this.trade.price + thirtySecond,
      settlement_time: "14:00",
      version: this.trade.version + 1,
    };
  }

  /** Takes an amendment of the latest version, or refuses one of another with a 409, as the API does. */
  public amend(body: Amendment): TradeDetail {
    this.sent.push(body);
    if (body.version !== this.trade.version) {
      const problem: Problem = {
        detail: `Version ${String(body.version)} is not the trade's latest: it is at version ${String(this.trade.version)}.`,
        status: httpStatus.conflict,
        title: "The trade has changed",
        type: "stale-trade",
      };
      throw new ApiError(httpStatus.conflict, problem, "The trade has changed");
    }
    this.trade = { ...this.trade, ...body, version: this.trade.version + 1 };
    return this.trade;
  }
}

const desk = new StandInDesk();

async function answer<TData>(data: TData): Promise<Answer<TData>> {
  await Promise.resolve();
  return { data, headers: new Headers(), status: ok };
}

function tradeKey(tradeId: number): readonly [string, string, number] {
  return ["gallery", "trade", tradeId];
}

interface TradeOptions<TSelected> {
  readonly query?: { readonly select?: (response: Answer<TradeDetail>) => TSelected } | undefined;
}

/** The trade, as `useTrade` in a generated client reads it, `select` choosing what of the response its data holds. */
function useTrade<TSelected = Answer<TradeDetail>>(
  tradeId: number,
  { query }: TradeOptions<TSelected> = {},
): UseQueryResult<TSelected, ErrorType<Problem>> {
  return useQuery({
    queryFn: async () => answer(desk.trade),
    queryKey: tradeKey(tradeId),
    ...query,
  });
}

interface AmendTradeOptions {
  readonly mutation?: { readonly meta?: Record<string, unknown> } | undefined;
}

/** The amendment, as `useAmendTrade` in a generated client sends it; the trade's query takes the saved trade, as an
 * app's `onSuccess` would put it there. */
function useAmendTrade({ mutation }: AmendTradeOptions = {}): UseMutationResult<
  Answer<TradeDetail>,
  ErrorType<Problem>,
  { readonly data: Amendment; readonly tradeId: number }
> {
  const queryClient = useQueryClient();
  return useMutation({
    ...mutation,
    mutationFn: async ({ data }) => {
      await Promise.resolve();
      return answer(desk.amend(data));
    },
    onSuccess: (saved, { tradeId }) => {
      queryClient.setQueryData(tradeKey(tradeId), saved);
    },
  });
}

export { TradeAmendment, desk, useAmendTrade, useTrade };
export type { TradeDetail };
