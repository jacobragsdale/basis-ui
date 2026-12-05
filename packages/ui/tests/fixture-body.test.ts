/* fixtureBody: a committed fixture's body, read as fixture mode reads it, for the generated client's handler of a
 * dataset route: base64 bytes as they are, a body file through what reads it, and an `ERROR` line for each thing that
 * stops it. packages/example answers its coupons route with it, in Chromium and in a Node DOM. */

import { afterEach, describe, expect, test } from "vite-plus/test";

import type { BodyFiles } from "#fixtures/handlers.ts";
import type { FixtureResponse, LoadedFixture } from "#fixtures/record.ts";
import { bodyOf, fixtureBody } from "#testing/fixture-body.ts";
import { fixturesKey } from "#testing/fixtures-key.ts";

const arrowStream = "application/vnd.apache.arrow.stream";
/** Bytes no text would hold: the start of an Arrow stream's continuation marker, a zero and a byte past ASCII. */
const bytes = [255, 255, 255, 255, 0, 200];

/** A fixture in `fixtures/` answering `GET /positions` with `response`. */
function fixture(file: string, response: FixtureResponse): LoadedFixture {
  return {
    file: `fixtures/${file}`,
    record: {
      format: "basis-ui-fixture/1",
      operation_id: "positions",
      recorded_at: "2026-12-05T00:00:00Z",
      request: { method: "GET", path: "/positions" },
      response,
    },
    source: "fixture",
  };
}

const inBase64 = fixture("positions.json", {
  body_base64: btoa(String.fromCodePoint(...bytes)),
  media_type: arrowStream,
  status: 200,
});
const inFile = fixture("trades.json", {
  body_file: "data/trades.arrows",
  media_type: arrowStream,
  status: 200,
});

/** Reads only `fixtures/data/trades.arrows`, as `vp dev` serves it, and nothing else. */
const served: BodyFiles = async (file) =>
  Promise.resolve(
    file === "fixtures/data/trades.arrows"
      ? new Response(new Uint8Array(bytes))
      : new Response(null, { status: 404 }),
  );

/** The setup basisTest() adds, holding `fixtures` as the fixture-mode plugin's module would. */
function withFixtures(fixtures: readonly LoadedFixture[]): void {
  Reflect.set(globalThis, fixturesKey, async () =>
    Promise.resolve({
      fixtures,
      generated: async () => Promise.resolve({}),
      operations: [],
      parameters: {},
      problems: [],
    }),
  );
}

afterEach(() => {
  Reflect.deleteProperty(globalThis, fixturesKey);
});

describe(fixtureBody, () => {
  test("gives a fixture's base64 bytes as they are, under its media type", async () => {
    withFixtures([inFile, inBase64]);
    const body = await fixtureBody("positions.json");
    expect(body.type).toBe(arrowStream);
    expect([...new Uint8Array(await body.arrayBuffer())]).toStrictEqual(bytes);
    const byPath = await fixtureBody("fixtures/positions.json");
    expect(await byPath.arrayBuffer()).toStrictEqual(await body.arrayBuffer());
  });

  test("names the app's fixtures when none has the name given", async () => {
    withFixtures([inBase64, inFile]);
    await expect(fixtureBody("position.json")).rejects.toThrow(
      "ERROR fixtureBody found no fixture position.json: name a file in fixtures/ by its name, such as positions.json, trades.json.",
    );
  });

  test("says a body file is read only in Chromium, where vp dev serves it", async () => {
    withFixtures([inFile]);
    await expect(fixtureBody("trades.json")).rejects.toThrow(
      "ERROR fixtureBody reads fixtures/trades.json's body_file only in Chromium, where vp dev serves it: name the test *.browser.test.ts, or *.browser.test.tsx if it holds JSX, or hold the body in the fixture as body_base64.",
    );
  });

  test("says how to configure the test run when basisTest()'s setup has not run", async () => {
    await expect(fixtureBody("positions.json")).rejects.toThrow(
      "ERROR fixtureBody found no fixtures to read, since this test run has not the setup basisTest() adds: write test: await basisTest() in vite.config.ts, beside plugins: basisPlugins(), as @basis/ui's README shows.",
    );
  });
});

describe(bodyOf, () => {
  test("reads a body file where it is served, as fixture mode streams it", async () => {
    const body = await bodyOf([inFile], "trades.json", served);
    expect(body.type).toBe(arrowStream);
    expect([...new Uint8Array(await body.arrayBuffer())]).toStrictEqual(bytes);
  });

  test("says which body file could not be read, as fixture mode does", async () => {
    const missing = fixture("curves.json", {
      body_file: "data/curves.arrows",
      media_type: arrowStream,
      status: 200,
    });
    await expect(bodyOf([missing], "curves.json", served)).rejects.toThrow(
      "ERROR fixtures/curves.json answers with the body file fixtures/data/curves.arrows, which could not be read (answered 404): write it, as the app's own task for its data says, or correct body_file.",
    );
  });
});
