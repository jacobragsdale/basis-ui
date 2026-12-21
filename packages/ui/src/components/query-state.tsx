/* QueryState: one component for every state of a query's data. While it first loads, a skeleton stands in; while it
 * waits to be enabled, as a query that needs the user's choice does, an Empty says what it waits for; if it failed, an ErrorAlert says why from the problem details the API answered, with a button to try again; with nothing
 * to show, an Empty says so; and otherwise its children draw the data, under the time it was current, which turns to
 * the warning colour once it is older than `staleAfter`. A refetch that fails keeps the data on show, with the error
 * above it. It reads TanStack Query's result, or anything shaped like it, and draws the body of the response a
 * generated client's hook returns. */

import { cn } from "cn";
import type { ReactElement, ReactNode } from "react";

import { isApiError } from "#api/api-error.ts";
import type { ApiResponse } from "#api/fetch.ts";
import { httpStatus } from "#api/http-status.ts";

/** Whether `instant` is longer ago than `threshold`, whose weeks and months are New York's calendar's. */
function isStale(
  instant: Temporal.Instant,
  { now, threshold }: { readonly now: Temporal.Instant; readonly threshold: Temporal.DurationLike },
): boolean {
  const staleFrom = instant.toZonedDateTimeISO(defaultZone).add(threshold);
  return staleFrom.epochMilliseconds < now.epochMilliseconds;
}

function relativeTime(
  instant: Temporal.Instant,
  { now }: { readonly now: Temporal.Instant },
): string {
  const diffSec = Math.round((now.epochMilliseconds - instant.epochMilliseconds) / 1000);
  const abs = Math.abs(diffSec);
  if (abs < 45) {
    return "just now";
  }
  const suffix = diffSec >= 0 ? "ago" : "from now";
  if (abs < 3600) {
    const mins = Math.round(abs / 60);
    return `${String(mins)} ${mins === 1 ? "minute" : "minutes"} ${suffix}`;
  }
  if (abs < 86_400) {
    const hours = Math.round(abs / 3600);
    return `${String(hours)} ${hours === 1 ? "hour" : "hours"} ${suffix}`;
  }
  const days = Math.round(abs / 86_400);
  return `${String(days)} ${days === 1 ? "day" : "days"} ${suffix}`;
}
import { defaultZone } from "#format/settings.ts";

import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "./empty.tsx";
import { ErrorAlert } from "./error-alert.tsx";
import { useSharedNow } from "./shared-clock.ts";
import { Skeleton } from "./skeleton.tsx";

/** The parts of a query QueryState reads, as TanStack Query's `useQuery` returns them. */
interface QueryLike<TData> {
  readonly data: TData | undefined;
  readonly error: unknown;
  readonly isPending: boolean;
  /** Whether the query is fetching: TanStack Query's `fetchStatus`. A pending query that is `idle` is disabled, waiting
   * for what it needs, rather than loading. */
  readonly fetchStatus?: "fetching" | "paused" | "idle" | undefined;
  /** Whether the query is fetching in the background while keeping previous data on screen. */
  readonly isFetching?: boolean | undefined;
  /** When the data was fetched, in milliseconds since the epoch; 0 before it ever was. */
  readonly dataUpdatedAt: number;
  readonly refetch: () => unknown;
}

/** What QueryState draws of a query's data: the body of the response a generated client's hook returns,
 * `{ data, status, headers }`, and any other data as it is. */
type QueryBody<TData> = TData extends ApiResponse<infer TBody> ? TBody : TData;

interface QueryStateProps<TData> {
  /** The query, such as a generated client's `usePositions()`, passed as the hook returns it. */
  readonly query: QueryLike<TData>;
  /** Draws the data once it is there and not empty. From a generated client's hook, it is the response's body. */
  readonly children: (data: QueryBody<NoInfer<TData>>) => ReactNode;
  /** Whether the data, as `children` takes it, has nothing to show: by default, an empty array. */
  readonly isEmpty?: ((data: QueryBody<NoInfer<TData>>) => boolean) | undefined;
  /** What the empty state says, such as "No trades today", and what may change that. */
  readonly emptyTitle?: string | undefined;
  /** The empty state's line under its title, such as what may change that. */
  readonly emptyDescription?: string | undefined;
  /** An action shown inside the empty state, such as a button to create the first record. */
  readonly emptyAction?: ReactNode;
  /** Who grants access when the query fails with HTTP 403 Forbidden, shown in place of a futile retry button. */
  readonly accessContact?: string | undefined;
  /** What the idle state says, while a disabled query waits for what it needs, such as "Choose a book", and what will
   * show once it has it. */
  readonly idleTitle?: string | undefined;
  /** The idle state's line under its title, such as what will show once the query has what it needs. */
  readonly idleDescription?: string | undefined;
  /** What stands in while the data first loads; three lines of skeleton by default. */
  readonly loading?: ReactNode;
  /** How old the data may be before its time turns to the warning colour, such as `{ minutes: 15 }`; without it, the
   * time is not shown. */
  readonly staleAfter?: Temporal.DurationLike | undefined;
  /** Places the states, as with `min-h-40`. */
  readonly className?: string | undefined;
}

const lines = ["first", "second", "third"] as const;

/** An empty array, or a data the caller says is empty. */
function emptyOf<TData>(data: TData, isEmpty: ((data: TData) => boolean) | undefined): boolean {
  return isEmpty === undefined ? Array.isArray(data) && data.length === 0 : isEmpty(data);
}

function isResponse(data: unknown): data is ApiResponse<unknown> {
  return (
    typeof data === "object" &&
    data !== null &&
    "data" in data &&
    "headers" in data &&
    data.headers instanceof Headers
  );
}

/** The body of a generated client's response, or the data itself. */
function bodyOf<TData>(data: TData): QueryBody<TData>;
function bodyOf(data: unknown): unknown {
  return isResponse(data) ? data.data : data;
}

/** Short clock time in New York for the "As of" line, such as `14:32 ET`. */
function clockLabel(instant: Temporal.Instant): string {
  const zoned = instant.toZonedDateTimeISO(defaultZone);
  const hour = String(zoned.hour).padStart(2, "0");
  const minute = String(zoned.minute).padStart(2, "0");
  return `${hour}:${minute} ET`;
}

/** When the data was current, as "As of 4 min. ago · 14:32 ET", in the warning colour once it is stale. */
function Age({
  updatedAt,
  staleAfter,
  refreshing,
}: {
  readonly updatedAt: number;
  readonly staleAfter: Temporal.DurationLike;
  readonly refreshing: boolean;
}): ReactElement {
  const now = useSharedNow();
  const then = Temporal.Instant.fromEpochMilliseconds(updatedAt);
  const stale = isStale(then, { now, threshold: staleAfter });
  return (
    <p
      data-slot="query-state-age"
      data-stale={stale ? "" : undefined}
      className={cn("text-xs text-muted-foreground", stale && "text-warning")}
    >
      <time dateTime={then.toString()} title={then.toZonedDateTimeISO(defaultZone).toString()}>
        As of {relativeTime(then, { now })} · {clockLabel(then)}
      </time>
      {stale ? " (stale)" : null}
      {refreshing ? " · Refreshing…" : null}
    </p>
  );
}

/** What a query with no data yet is doing: loading, waiting to be enabled, or failed with no data to keep showing. */
function unloadedState(query: QueryLike<unknown>): "loading" | "idle" | "failed" {
  if (!query.isPending) {
    return "failed";
  }
  return query.fetchStatus === "idle" ? "idle" : "loading";
}

/** An Empty that says what is, or is not, there, with an optional action. */
function Nothing({
  title,
  description,
  action,
}: {
  readonly title: string;
  readonly description: string | undefined;
  readonly action?: ReactNode;
}): ReactElement {
  return (
    <Empty>
      <EmptyHeader>
        <EmptyTitle>{title}</EmptyTitle>
        {description === undefined ? null : <EmptyDescription>{description}</EmptyDescription>}
      </EmptyHeader>
      {action === undefined ? null : <EmptyContent>{action}</EmptyContent>}
    </Empty>
  );
}

function forbiddenDetail(error: unknown, accessContact: string | undefined): string {
  if (isApiError(error) && typeof error.problem.detail === "string") {
    return error.problem.detail;
  }
  return accessContact === undefined
    ? "Ask your desk head or support if you need permission to view this data."
    : `Contact ${accessContact} to request access.`;
}

/** Non-retryable access-denied state for HTTP 403 Forbidden. */
function ForbiddenState({
  error,
  accessContact,
}: {
  readonly error: unknown;
  readonly accessContact: string | undefined;
}): ReactElement {
  return (
    <Nothing
      title="You do not have access to this"
      description={forbiddenDetail(error, accessContact)}
    />
  );
}

/** A query with no data yet: loading, waiting to be enabled, or failed with no data to keep showing. */
function Unloaded({
  query,
  loading,
  idleTitle,
  idleDescription,
  accessContact,
  className,
}: {
  readonly query: QueryLike<unknown>;
  readonly loading: ReactNode;
  readonly idleTitle: string;
  readonly idleDescription: string | undefined;
  readonly accessContact: string | undefined;
  readonly className: string | undefined;
}): ReactElement {
  const state = unloadedState(query);
  const forbidden = state === "failed" && isApiError(query.error, httpStatus.forbidden);
  return (
    <div data-slot="query-state" data-state={forbidden ? "forbidden" : state} className={className}>
      {state === "loading"
        ? (loading ?? (
            <output aria-busy="true" aria-label="Loading" className="flex flex-col gap-2">
              {lines.map((line) => (
                <Skeleton key={line} className="h-5 w-full" />
              ))}
            </output>
          ))
        : null}
      {state === "idle" ? <Nothing title={idleTitle} description={idleDescription} /> : null}
      {forbidden ? <ForbiddenState error={query.error} accessContact={accessContact} /> : null}
      {state === "failed" && !forbidden ? (
        <ErrorAlert
          error={query.error ?? new Error("The data could not be loaded.")}
          onRetry={() => {
            query.refetch();
          }}
        />
      ) : null}
    </div>
  );
}

/** A query's data, or what stands in for it: loading, failed, empty, and how old it is.
 *
 * @use For every state of a query's data in one place: loading, waiting, failed, empty and stale. For an error alone,
 * use ErrorAlert; a DataTable takes its query's `loading` and `error` itself.
 * @see ErrorAlert, Empty, Skeleton, DataTable
 *
 * @example
 * ```tsx
 * import { QueryState } from "@basis/ui";
 *
 * // A query result as useQuery gives it; here, two positions fetched a minute ago.
 * const positions = {
 *   data: [{ cusip: "912828C57", par: 5_000_000 }, { cusip: "037833100", par: 2_000_000 }],
 *   dataUpdatedAt: Date.now() - 60_000,
 *   error: null,
 *   isPending: false,
 *   refetch: () => undefined,
 * };
 *
 * <QueryState query={positions} emptyTitle="No positions" staleAfter={{ minutes: 15 }}>
 *   {(rows) => (
 *     <ul>
 *       {rows.map((row) => (
 *         <li key={row.cusip}>{row.cusip}</li>
 *       ))}
 *     </ul>
 *   )}
 * </QueryState>;
 * ```
 */
function QueryState<TData>(props: QueryStateProps<TData>): ReactElement {
  const { query, children, isEmpty, emptyTitle = "Nothing to show" } = props;
  if (query.data === undefined) {
    return (
      <Unloaded
        query={query}
        loading={props.loading}
        idleTitle={props.idleTitle ?? "Nothing chosen yet"}
        idleDescription={props.idleDescription}
        accessContact={props.accessContact}
        className={props.className}
      />
    );
  }
  const data = bodyOf(query.data);
  const empty = emptyOf(data, isEmpty);
  return (
    <div
      data-slot="query-state"
      data-state={empty ? "empty" : "ready"}
      className={cn("flex flex-col gap-2", props.className)}
    >
      <ErrorAlert
        error={query.error}
        onRetry={() => {
          query.refetch();
        }}
      />
      {empty ? (
        <Nothing
          title={emptyTitle}
          description={props.emptyDescription}
          action={props.emptyAction}
        />
      ) : (
        children(data)
      )}
      {props.staleAfter === undefined || query.dataUpdatedAt === 0 ? null : (
        <Age
          updatedAt={query.dataUpdatedAt}
          staleAfter={props.staleAfter}
          refreshing={query.isFetching === true}
        />
      )}
    </div>
  );
}

export { QueryState };
export type { QueryBody, QueryLike, QueryStateProps };
