/* What a page `vp run shot` pictures logs as errors, and which of them are the API's answers the page shows.
 *
 * A request to `/api` answered with a 4xx, such as the 422 a fixture gives a trade the desk refuses, or the 404 of a
 * bond that is not there, is the page's to show: `BasisApp` reports the failed query or mutation to telemetry, which
 * writes `[telemetry] error ApiError ...` to the console, and Chromium logs `Failed to load resource: the server
 * responded with a status of 422`, while the page shows the refusal in its form, a toast or an `ErrorAlert`. Those two
 * lines are written to the console file as answers the page shows, and fail no shot. Every other error, an uncaught
 * exception, a 5xx, a request that failed, a telemetry error that is not the API's answer, still fails it. */

import type { ConsoleMessage, JSHandle, Page } from "playwright";

import type { ShotProblem } from "./shot-report.ts";

/** What the page logged, by the time it is read: the errors, each a line, and the API's 4xx answers it showed. */
interface Logged {
  readonly errors: readonly string[];
  readonly answers: readonly string[];
}

/** A line the page logged as an error, and whether it is an API's 4xx answer the page shows. */
interface Line {
  readonly text: string;
  readonly answer: boolean;
}

const clientErrors = { first: 400, last: 499 };

function isClientError(status: unknown): boolean {
  return typeof status === "number" && status >= clientErrors.first && status <= clientErrors.last;
}

/** Whether `url`'s path is under `/api`. */
function isApi(url: string): boolean {
  try {
    return /^\/api(?:\/|$)/u.test(new URL(url).pathname);
  } catch {
    return false;
  }
}

/** What a telemetry error's error says: its name and status. */
async function errorOf(
  handle: JSHandle | undefined,
): Promise<{ readonly name: unknown; readonly status: unknown }> {
  if (handle === undefined) {
    return { name: null, status: null };
  }
  return handle.evaluate(
    (value: unknown): { readonly name: unknown; readonly status: unknown } => ({
      name: value instanceof Error ? value.name : null,
      status: value instanceof Error ? Reflect.get(value, "status") : null,
    }),
  );
}

/** Where a telemetry error came from, by its attributes' `source`. */
async function sourceOf(handle: JSHandle | undefined): Promise<unknown> {
  if (handle === undefined) {
    return null;
  }
  return handle.evaluate((value: unknown): unknown =>
    typeof value === "object" && value !== null ? Reflect.get(value, "source") : null,
  );
}

/** Whether a telemetry error's handles hold the API's 4xx answer to a query or a mutation; a handle that is gone by
 * then, as on a page that navigated, does not. */
async function isTelemetryAnswer(handles: readonly JSHandle[]): Promise<boolean> {
  const [, error, attributes] = handles;
  try {
    const { name, status } = await errorOf(error);
    const source = await sourceOf(attributes);
    return (
      name === "ApiError" && isClientError(status) && (source === "query" || source === "mutation")
    );
  } catch {
    return false;
  }
}

/** Whether a console error is the API's 4xx answer to a query or a mutation, which `BasisApp` reports and the page
 * shows: Chromium's line for the response, or telemetry's for the error. */
async function isAnswer(message: ConsoleMessage): Promise<boolean> {
  const text = message.text();
  const loaded =
    /^Failed to load resource: the server responded with a status of (?<status>\d{3})\b/u.exec(
      text,
    );
  if (loaded !== null) {
    return isClientError(Number(loaded.groups?.["status"])) && isApi(message.location().url);
  }
  return text.startsWith("[telemetry] error") && isTelemetryAnswer(message.args());
}

/** A line of the console file, from what the page logged. */
async function lineOf(logged: ConsoleMessage | Error): Promise<Line> {
  if (logged instanceof Error) {
    return { answer: false, text: `uncaught: ${logged.stack ?? logged.message}` };
  }
  return { answer: await isAnswer(logged), text: `console: ${logged.text()}` };
}

/** Collects what `page` logs as errors from now on, read once the shot is taken. */
function recordConsole(page: Page): { readonly read: () => Promise<Logged> } {
  const logged: (ConsoleMessage | Error)[] = [];
  page.on("console", (message) => {
    if (message.type() === "error") {
      logged.push(message);
    }
  });
  page.on("pageerror", (error) => {
    logged.push(error);
  });
  return {
    read: async () => {
      const lines = await Promise.all(logged.map(async (each) => lineOf(each)));
      return {
        answers: lines.filter(({ answer }) => answer).map(({ text }) => text),
        errors: lines.filter(({ answer }) => !answer).map(({ text }) => text),
      };
    },
  };
}

/** The most of an error an `ERROR` line quotes. */
const quotedAtMost = 160;

/** The first line of an error, quoted in an `ERROR` line, without the separators that start a line's fix. */
function quotedError(error: string): string {
  const [first = ""] = error.split("\n");
  const cut = first.length > quotedAtMost ? `${first.slice(0, quotedAtMost)}...` : first;
  return `"${cut.replaceAll(/[:;] /gu, ", ")}"`;
}

/** The problem a page that logged errors is, if it logged any: how many, the first, and the API's 4xx answers the
 * page shows, which are not counted. */
function consoleProblems(
  route: string,
  { errors, answers }: Logged,
  file: string,
): readonly ShotProblem[] {
  const [first] = errors;
  if (first === undefined) {
    return [];
  }
  const count = `${String(errors.length)} error${errors.length === 1 ? "" : "s"}`;
  const shown =
    answers.length === 0
      ? ""
      : `, besides ${String(answers.length)} line${answers.length === 1 ? "" : "s"} of the API's 4xx answers the page shows, which are not counted`;
  return [
    {
      kind: "console",
      message: `ERROR ${route} logged ${count}, the first ${quotedError(first)}${shown}, all listed in ${file}: fix them, or read them there before trusting the picture.`,
      route,
    },
  ];
}

/** The lines of the console file: each error, then each API answer the page shows, marked as not counted. */
function consoleLines({ errors, answers }: Logged): readonly string[] {
  return [
    ...errors,
    ...answers.map((text) => `shown, not counted, as the API's 4xx answer the page shows: ${text}`),
  ];
}

export { consoleLines, consoleProblems, recordConsole };
export type { Logged };
