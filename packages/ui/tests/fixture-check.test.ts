/* `vp run verify`'s check of the fixtures in git, run as the preset runs it: Node on src/preset/tasks.ts, in an
 * app's root, here a temporary one holding basis's sample document. */

import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";

import { makeApp, record, removeApp, writeIn } from "./fixture-app.ts";

/* Each test here starts Node on a task, the compiler, a build, a browser or vp, which a busy CI runner can make take
 * many seconds: a minute holds there, where Vitest's 5 s did not, and a test that hangs still fails. */
vi.setConfig({ testTimeout: 60_000 });

const script = fileURLToPath(new URL("../src/preset/tasks.ts", import.meta.url));

let app = "";

/** A fixture of `operation` with no body in its response, asking `request`. */
function asking(operation: string, request: Readonly<Record<string, unknown>>): string {
  return JSON.stringify({
    format: "basis-ui-fixture/1",
    operation_id: operation,
    recorded_at: "2026-11-06T14:30:00Z",
    request,
    response: { status: 201 },
  });
}

/** A fixture of `POST /settlements` asking for `bodyMatch`, its request holding `body` when given. */
function settlement(bodyMatch: unknown, body?: unknown): string {
  return asking("record_settlement", {
    body,
    body_match: bodyMatch,
    method: "POST",
    path: "/settlements",
  });
}

/** The fixture check's exit status and output in the app. */
function checkFixtures(...args: string[]): {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
} {
  const { status, stdout, stderr } = spawnSync(process.execPath, [script, "fixtures", ...args], {
    cwd: app,
    encoding: "utf8",
  });
  return { status, stderr, stdout };
}

beforeEach(() => {
  app = makeApp({ "fixtures/conventions.json": record("conventions", "GET /conventions") });
});

afterEach(() => {
  removeApp(app);
});

describe("vp run verify's fixture check", () => {
  test("passes the fixtures openapi.json answers", () => {
    expect(checkFixtures()).toStrictEqual({
      status: 0,
      stderr: "",
      stdout: "The 1 fixture in fixtures/ is a record openapi.json answers.\n",
    });
  });

  test("fails one the document has left behind, with its line, and leaves the records to vp dev", () => {
    writeIn(app, "fixtures/retired.json", record("retired", "GET /retired"));
    writeIn(app, ".fixtures/also-retired.json", record("also_retired", "GET /also-retired"));
    const check = checkFixtures();
    expect(check.status).toBe(1);
    expect(check.stderr).toMatch(/^ERROR fixtures\/retired\.json: .+\.\n$/u);
  });

  test("is vp run fixtures check too", () => {
    expect(checkFixtures("check").stdout).toBe(
      "The 1 fixture in fixtures/ is a record openapi.json answers.\n",
    );
  });

  test("fails a body the operation's schema does not accept, naming each field at fault", () => {
    writeIn(
      app,
      "fixtures/conventions-wrong.json",
      record("conventions", "GET /conventions", {
        body: [{ convention: "ACT/ACT", year_days: 365 }],
        media_type: "application/json",
        status: 200,
      }),
    );
    expect(checkFixtures("check")).toStrictEqual({
      status: 1,
      stderr:
        'ERROR fixtures/conventions-wrong.json: response.body is not what operation conventions answers 200 with in openapi.json: 0.convention: Invalid option: expected one of "30/360"|"ACT/360"|"ACT/365F"; correct the body, or replace the file with one vp run fixtures new conventions --status 200 writes.\n',
      stdout: "",
    });
  });

  test("passes a body_match of fields the operation's body declares, and fails one it cannot match", () => {
    writeIn(app, "fixtures/settlement-large.json", settlement({ face: 250_000_000 }));
    expect(checkFixtures("check").status).toBe(0);
    writeIn(app, "fixtures/settlement-large.json", settlement({ notional: 250_000_000 }));
    writeIn(app, "fixtures/settlement-zero.json", settlement({ face: "large" }));
    writeIn(
      app,
      "fixtures/settlement-shown.json",
      settlement(
        { face: 250_000_000 },
        { face: 1, security_id: "US91282CRF04", settle: "2026-11-10" },
      ),
    );
    writeIn(
      app,
      "fixtures/conventions-asking.json",
      asking("conventions", { body_match: { all: true }, method: "GET", path: "/conventions" }),
    );
    expect(checkFixtures("check")).toStrictEqual({
      status: 1,
      stderr: [
        "ERROR fixtures/conventions-asking.json: request.body_match names a body, but operation conventions takes no JSON body in openapi.json; remove body_match.",
        "ERROR fixtures/settlement-large.json: request.body_match names notional, which operation record_settlement's body does not declare in openapi.json; name fields its body declares, of security_id, face, settle.",
        "ERROR fixtures/settlement-shown.json: request.body does not hold body_match's values, so the fixture would not answer the body it shows; make request.body hold each of body_match's keys with its value, or remove request.body.",
        "ERROR fixtures/settlement-zero.json: request.body_match is not what operation record_settlement's body takes in openapi.json: face: Invalid input: expected number, received string; correct the value, as a request the page sends would hold it.",
        "",
      ].join("\n"),
      stdout: "",
    });
  });
});
