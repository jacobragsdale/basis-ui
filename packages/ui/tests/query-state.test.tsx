// @vitest-environment happy-dom
/* What QueryState draws of a query: the body of a generated hook's response or data as it is, and its age against a
 * threshold in any unit. */

import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import type { UseQueryResult } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { http, HttpResponse } from "msw";
import type { ReactElement } from "react";
import { afterAll, afterEach, describe, expect, expectTypeOf, test } from "vite-plus/test";

import { apiFetch } from "#api/mutator.ts";
import { QueryState } from "#index.ts";
import { mockApi } from "#testing/mock-api.ts";

const api = await mockApi(
  http.get("*/api/trades", () => HttpResponse.json([{ cusip: "912828C57" }])),
  http.get("*/api/orders", () => HttpResponse.json([])),
);

afterAll(async () => {
  await api.close();
});

afterEach(cleanup);

interface Trade {
  readonly cusip: string;
}

/** A response as orval types it. */
type TradesResponse = { data: Trade[]; status: 200 } & { headers: Headers };

/** A hook as orval generates it. */
function useTrades(path: string): UseQueryResult<TradesResponse> {
  return useQuery({
    queryFn: async () => apiFetch<TradesResponse>(path),
    queryKey: [path],
  });
}

function Trades({ path }: { readonly path: string }): ReactElement {
  const trades = useTrades(path);
  return (
    <QueryState query={trades} emptyTitle="No trades" isEmpty={(rows) => rows.length === 0}>
      {(rows) => {
        expectTypeOf(rows).toEqualTypeOf<Trade[]>();
        return <p>{rows.map(({ cusip }) => cusip).join(", ")}</p>;
      }}
    </QueryState>
  );
}

function fetched<TData>(
  data: TData,
  daysAgo = 0,
): Parameters<typeof QueryState<TData>>[0]["query"] {
  return {
    data,
    dataUpdatedAt: Date.now() - daysAgo * 86_400_000,
    error: null,
    isPending: false,
    refetch: (): undefined => undefined,
  };
}

describe(QueryState, () => {
  test("draws the body of a generated hook's response", async () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <Trades path="/trades" />
        <Trades path="/orders" />
      </QueryClientProvider>,
    );
    expect(await screen.findByText("912828C57")).toBeTruthy();
    expect(await screen.findByText("No trades")).toBeTruthy();
  });

  test("draws any other data as it is, a data member of its own among them", () => {
    render(
      <QueryState query={fetched({ data: ["912828C57"], status: 200 })}>
        {(page) => {
          expectTypeOf(page).toEqualTypeOf<{ data: string[]; status: number }>();
          return <p>{page.data.join(", ")}</p>;
        }}
      </QueryState>,
    );
    expect(screen.getByText("912828C57")).toBeTruthy();
  });

  test("takes a staleAfter in weeks or months", () => {
    render(
      <>
        <QueryState query={fetched("fresh", 6)} staleAfter={{ weeks: 1 }}>
          {(text) => text}
        </QueryState>
        <QueryState query={fetched("stale", 8)} staleAfter={{ weeks: 1 }}>
          {(text) => text}
        </QueryState>
        <QueryState query={fetched("stale", 32)} staleAfter={{ months: 1 }}>
          {(text) => text}
        </QueryState>
      </>,
    );
    const ages = [...document.querySelectorAll("[data-slot=query-state-age]")];
    expect(ages.map((age) => age.hasAttribute("data-stale"))).toStrictEqual([false, true, true]);
  });
});
