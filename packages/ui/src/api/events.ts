/* Server-sent events, read from a response as it arrives. The browser's own `EventSource` sends no token and says
 * nothing of why it failed, so an app reads its API's events here, over the same request as every other call. */

import { streamedResponse } from "./fetch.ts";
import { NetworkError } from "./network-error.ts";

const eventStream = "text/event-stream";

/** One event of the stream. */
interface ServerEvent {
  /** The event's name, `message` when the API gives none. */
  readonly event: string;
  /** Its data, as the text the API sent, usually JSON: parse it with the event's own Zod schema. */
  readonly data: string;
}

/** The events in text that arrives in pieces: a blank line ends one, `event:` names it, each `data:` adds a line to it,
 * and any other line, such as the `:` comment that keeps the stream open, is passed over. */
async function* eventsIn(pieces: AsyncIterable<string>): AsyncGenerator<ServerEvent, void> {
  let rest = "";
  let event = "";
  let data: string[] = [];
  for await (const piece of pieces) {
    const lines = `${rest}${piece}`.split("\n");
    rest = lines.pop() ?? "";
    for (const line of lines) {
      const [, field = "", value = ""] = /^([^:\r]*)(?:: ?([^\r]*))?/u.exec(line) ?? [];
      if (line === "" || line === "\r") {
        if (data.length > 0) {
          yield { data: data.join("\n"), event: event === "" ? "message" : event };
        }
        event = "";
        data = [];
      } else if (field === "event") {
        event = value;
      } else if (field === "data") {
        data.push(value);
      }
    }
  }
}

/** The events the API sends at `url`, one by one as they arrive, until the API ends the stream or the loop is left.
 * The URL comes from the generated client, and the request goes out as the client's own do: under `/api`, with the
 * user's token, and a failure to open the stream asked again when it may pass, then thrown as an `ApiError` or a
 * `NetworkError`. A stream cut off once open throws a `NetworkError`, and it is the app that opens it again. An abort
 * of `signal` closes the stream and throws its reason, as `fetch` does.
 *
 * @use For a list or a log the API keeps up to date with server-sent events. For data that can be asked for again, poll
 * the operation's hook with `refetchInterval`; for a dataset, `arrowResponse`.
 *
 * @example
 * ```ts
 * import { apiEvents } from "@basis/ui";
 *
 * for await (const { data } of apiEvents(getChangesUrl(), { signal })) {
 *   const change = changeSchema.parse(JSON.parse(data));
 *   queryClient.setQueryData(getTradeQueryKey(change.id), change);
 * }
 * ```
 */
async function* apiEvents(url: string, init: RequestInit = {}): AsyncGenerator<ServerEvent, void> {
  const { body, headers } = await streamedResponse(url, eventStream, init);
  const type = headers.get("content-type") ?? "no content type";
  if (body === null || !type.startsWith(eventStream)) {
    await body?.cancel();
    throw new Error(
      `ERROR ${url} answered ${type}, which holds no events: give apiEvents an operation that answers ${eventStream}.`,
    );
  }
  try {
    yield* eventsIn(body.pipeThrough(new TextDecoderStream()));
  } catch (error) {
    throw error instanceof TypeError ? new NetworkError(error.message, { cause: error }) : error;
  }
}

export { apiEvents };
export type { ServerEvent };
