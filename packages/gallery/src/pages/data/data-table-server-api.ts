/* A stand-in for an app's generated client, for the data page's table of the API's pages: `listTrades` answers a page
 * of 1,240 trades, filtered by issuer and desk, as an API of `page` and `page_size` parameters does, and
 * `getListTradesQueryOptions` and `useListTrades` are written as orval writes them, so the page that calls them is the
 * README's. It records each request, and a test can hold the answers until it lets them go. */

import { useQuery } from "@tanstack/react-query";
import type { UseQueryOptions, UseQueryResult } from "@tanstack/react-query";

const desks = ["Rates", "Credit", "Agency"] as const;

type Desk = (typeof desks)[number];

interface Trade {
  readonly trade_id: number;
  readonly trade_date: string;
  readonly desk: Desk;
  readonly issuer: string;
  /** Face in dollars. */
  readonly face: number;
  readonly price: number;
}

/** A page of trades, as the API answers it. */
interface TradePage {
  readonly items: readonly Trade[];
  readonly page: number;
  readonly page_size: number;
  readonly total: number;
}

/** What the list takes, as the API's query parameters. */
interface ListTradesParams {
  readonly page?: number | undefined;
  readonly page_size?: number | undefined;
  readonly issuer?: string | undefined;
  readonly desk?: Desk | undefined;
}

/** The answer, as the generated client gives it. */
interface ListTradesResponse {
  readonly data: TradePage;
}

const issuers = [
  "US Treasury",
  "Fannie Mae",
  "Freddie Mac",
  "Apple Inc",
  "Microsoft",
  "Ginnie Mae",
  "Toyota Motor Credit",
];

/** How many trades the API holds. */
const tradeCount = 1240;

/** The first trade's id: the newest's is this and the count. */
const firstId = 100_000;

/** The faces, in dollars, and prices the trades take, in turn. */
const sizes: readonly Pick<Trade, "face" | "price">[] = [
  { face: 1_000_000, price: 98.5 },
  { face: 2_000_000, price: 99.25 },
  { face: 5_000_000, price: 99.75 },
  { face: 10_000_000, price: 100 },
  { face: 25_000_000, price: 100.5 },
];

/** The days the trades were made on, in turn, the newest first. */
const days = ["2026-11-30", "2026-11-27", "2026-11-26", "2026-11-25", "2026-11-24", "2026-11-23"];

/** The item `index` lands on, going round `items`. */
function inTurn<TItem>(items: readonly TItem[], index: number, fallback: TItem): TItem {
  return items[index % items.length] ?? fallback;
}

/** The trades, the newest first. */
const trades: readonly Trade[] = Array.from({ length: tradeCount }, (_unused, index) => ({
  desk: inTurn(desks, index, "Rates"),
  ...inTurn(sizes, index, { face: 0, price: 0 }),
  issuer: inTurn(issuers, index, "US Treasury"),
  trade_date: inTurn(days, index, ""),
  trade_id: firstId + tradeCount - index,
}));

/** Each request the list was asked, in order. */
const requests: ListTradesParams[] = [];

/** While set, every answer waits for it. */
const holding: { gate?: PromiseWithResolvers<boolean> | undefined } = {};

/** Holds every answer until the function it returns is called, as a slow API would. */
function holdAnswers(): () => void {
  const gate = Promise.withResolvers<boolean>();
  holding.gate = gate;
  return () => {
    holding.gate = undefined;
    gate.resolve(true);
  };
}

/** The trades `params` keep. */
function kept(params: ListTradesParams): readonly Trade[] {
  const issuer = params.issuer?.toLowerCase();
  return trades.filter(
    (trade) =>
      (issuer === undefined || trade.issuer.toLowerCase().includes(issuer)) &&
      (params.desk === undefined || trade.desk === params.desk),
  );
}

/** The API's page size where a request names none. */
const defaultPageSize = 50;

/** A page of the trades, as `GET /trades` answers it. */
async function listTrades(params: ListTradesParams = {}): Promise<ListTradesResponse> {
  requests.push(params);
  await holding.gate?.promise;
  const { page = 1, page_size: pageSize = defaultPageSize } = params;
  const all = kept(params);
  const items = all.slice((page - 1) * pageSize, page * pageSize);
  return { data: { items, page, page_size: pageSize, total: all.length } };
}

type ListTradesQueryOptions = UseQueryOptions<ListTradesResponse>;

function getListTradesQueryOptions(params: ListTradesParams = {}): ListTradesQueryOptions {
  return { queryFn: async () => listTrades(params), queryKey: ["/trades", params] };
}

function useListTrades(
  params: ListTradesParams = {},
  options: { readonly query?: Partial<ListTradesQueryOptions> } = {},
): UseQueryResult<ListTradesResponse> {
  return useQuery({ ...getListTradesQueryOptions(params), ...options.query });
}

export {
  desks,
  firstId,
  getListTradesQueryOptions,
  holdAnswers,
  requests,
  tradeCount,
  useListTrades,
};
export type { Desk, ListTradesParams, Trade, TradePage };
