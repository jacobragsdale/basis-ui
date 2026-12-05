/* A fixture's `body_match`: the record format takes a JSON object of keys and values holding no JWT, and fixture mode's
 * handler answers with the fixture only a request whose JSON body holds each of them with an equal value, before a
 * fixture of the same request without it, whatever their files' order. */

import { getResponse } from "msw";
import { describe, expect, test } from "vite-plus/test";

import { fixtureHandlers } from "#fixtures/handlers.ts";
import { loadFixtureFiles, parseFixtureRecord } from "#fixtures/load.ts";
import type { Telemetry } from "#shell/telemetry.ts";

/** A JWT's shape, as a bearer token has it. */
const token =
  "eyJhbGciOiJFUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJkZXYtdXNlciJ9.c2lnbmF0dXJlLW9mLXRoZS10b2tlbg";

/** A fixture of `POST /trades`, asking for `bodyMatch` when given, answering 201 with `{ name }`. */
function booking(name: string, bodyMatch?: unknown): Record<string, unknown> {
  return {
    format: "basis-ui-fixture/1",
    operation_id: "book_trade",
    recorded_at: "2026-11-06T14:30:00Z",
    request: {
      method: "POST",
      path: "/trades",
      ...(bodyMatch === undefined ? {} : { body_match: bodyMatch }),
    },
    response: { body: { name }, media_type: "application/json", status: 201 },
  };
}

/** What is wrong with `value` as a record, or `[]`. */
function problemsOf(value: unknown): readonly string[] {
  const parsed = parseFixtureRecord(value);
  return "problems" in parsed ? parsed.problems : [];
}

/** The fixtures `fixtures/` would hold as `records`, in their order. */
function fixturesOf(
  ...records: readonly Record<string, unknown>[]
): ReturnType<typeof loadFixtureFiles>["fixtures"] {
  const files = Object.fromEntries(
    records.map((record, index) => [`fixtures/${String(index)}.json`, record]),
  );
  return loadFixtureFiles("fixture", files).fixtures;
}

/** The body fixture mode answers `POST /api/trades` with, sent `body`, and the source it reports. */
async function posted(
  fixtures: ReturnType<typeof fixturesOf>,
  body: string,
): Promise<{ readonly source: unknown; readonly body: unknown }> {
  const sources: unknown[] = [];
  const telemetry: Telemetry = {
    error: () => {
      // No error is reported here.
    },
    event: (_name, attributes = {}) => {
      sources.push(attributes["source"]);
    },
    timing: () => {
      // Nor any timing.
    },
  };
  const handlers = fixtureHandlers({ fixtures, generated: [], records: [], telemetry });
  const request = new Request("http://localhost:20000/api/trades", { body, method: "POST" });
  const response = await getResponse(handlers, request);
  return { body: await response?.json(), source: sources[0] };
}

describe("a fixture's body_match", () => {
  test("is a JSON object, of keys and values that hold no JWT", () => {
    expect(
      problemsOf(booking("asking", { book: { desk: "Credit" }, face: 250_000_000 })),
    ).toStrictEqual([]);
    expect(problemsOf(booking("asking", [250_000_000]))[0]).toMatch(/^request\.body_match: /u);
    expect(problemsOf(booking("asking", "face"))[0]).toMatch(/^request\.body_match: /u);
    const withToken = problemsOf(booking("asking", { token }));
    expect(withToken).toHaveLength(1);
    expect(withToken.join("\n")).not.toContain(token);
  });

  test("answers a body holding each of its keys with an equal value, before a plain fixture earlier by name", async () => {
    // The plain fixture comes first by name, and still loses to one whose body_match the body meets.
    const fixtures = fixturesOf(
      booking("booked"),
      booking("over the limit", { book: { desk: "Credit" }, face: 250_000_000 }),
      booking("on a holiday", { settle_date: "2026-11-11" }),
    );
    const ticket = { book: { desk: "Credit" }, face: 250_000_000, settle_date: "2026-11-12" };
    const answered = async (body: unknown): Promise<unknown> => {
      const { body: answer } = await posted(fixtures, JSON.stringify(body));
      return answer;
    };
    expect(await answered(ticket)).toStrictEqual({ name: "over the limit" });
    expect(await answered({ face: 1, settle_date: "2026-11-11" })).toStrictEqual({
      name: "on a holiday",
    });
    // A key's value is compared whole: an object with one more key is another value.
    expect(await answered({ ...ticket, book: { desk: "Credit", trader: "A" } })).toStrictEqual({
      name: "booked",
    });
    expect(await answered({ ...ticket, face: 1 })).toStrictEqual({ name: "booked" });
    expect(await answered([ticket])).toStrictEqual({ name: "booked" });
    expect(await posted(fixtures, "not JSON")).toMatchObject({ body: { name: "booked" } });
  });

  test("leaves a request no fixture's body_match meets, with no plain fixture, to the generated handlers", async () => {
    const fixtures = fixturesOf(booking("over the limit", { face: 250_000_000 }));
    expect(await posted(fixtures, JSON.stringify({ face: 1 }))).toMatchObject({ source: "none" });
    expect(await posted(fixtures, JSON.stringify({ face: 250_000_000 }))).toStrictEqual({
      body: { name: "over the limit" },
      source: "fixture",
    });
  });
});
