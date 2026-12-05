/* The fixtures `vp run new` reads and writes: the operation's fixture of success its test answers with and its page
 * opens at, one in `fixtures/` before one made from the schema, so a page of a bond opens at the bond a committed
 * fixture holds rather than at a placeholder; a form's refusal, where its operation declares a 422; and, where the
 * scaffold writes a fixture of success beside a refusal that answers the same request, a `request.body_match` of the
 * refusal's own body on the refusal, so fixture mode answers that body with the refusal and any other with success. */

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { pascal } from "./api-operations.ts";
import type { ApiDocument, ApiOperation } from "./api-operations.ts";
import { answering, asNewFixture, fixtureParameters, readFixtures } from "./fixture-files.ts";
import { fixtureFor, requestFor } from "./fixture-new.ts";
import type { NewFixture } from "./fixture-new.ts";
import { objectOf } from "./openapi-walk.ts";
import type { Scaffold } from "./scaffold-plan.ts";

const firstSuccess = 200;
const lastSuccess = 299;
const refused = 422;

/** Whether a fixture answers with success. */
function succeeds(fixture: NewFixture): boolean {
  const { status } = fixture.response;
  return typeof status === "number" && status >= firstSuccess && status <= lastSuccess;
}

/** A fixture in `fixtures/` of the operation, with its file and the values its path gives the path parameters. */
interface OwnFixture {
  readonly file: string;
  readonly fixture: NewFixture;
  readonly values: Readonly<Record<string, string>>;
}

/** The fixtures in `fixtures/` of `operation`, in the order of their names, but `file`, the scaffold's own, which
 * `--force` replaces: each whose query is the one the page asks, so that fixture mode answers the page with it. */
function ownFixtures(
  root: string,
  api: ApiDocument,
  { operation, file }: { readonly operation: ApiOperation; readonly file: string },
): readonly OwnFixture[] {
  const asked = JSON.stringify(requestFor(api, operation, false).query ?? {});
  const own = readFixtures(root, { records: false }).fixtures.filter(
    (loaded) =>
      loaded.file !== file &&
      loaded.record.operation_id === operation.id &&
      JSON.stringify(loaded.record.request.query ?? {}) === asked,
  );
  const values = fixtureParameters(root, own);
  return own.map((loaded) => ({
    file: loaded.file,
    fixture: asNewFixture(loaded.record),
    values: values[loaded.file] ?? {},
  }));
}

/** The fixture of success a scaffold's test answers with, and the values it gives the path parameters: one in
 * `fixtures/` that answers the request a schema's example makes, written by hand where the schema is one no example
 * can be made from, else the first of the operation's answered with success, as a committed bond's, else one made from
 * the schema, which gives none. */
function successOf(
  api: ApiDocument,
  operation: ApiOperation,
  own: readonly OwnFixture[],
): { readonly fixture: NewFixture; readonly values: Readonly<Record<string, string>> } {
  const request = requestFor(api, operation, false);
  const succeeded = own.filter(({ fixture }) => succeeds(fixture));
  const found =
    succeeded.find(
      ({ fixture }) =>
        fixture.request.method === request.method && fixture.request.path === request.path,
    ) ?? succeeded[0];
  return found ?? { fixture: fixtureFor(api, operation), values: {} };
}

/** A form's refusal, where its operation declares a 422 with a body: the first fixture of it in `fixtures/`, else one
 * made from the schema, and the generated handler that answers with it. */
function refusalOf(
  api: ApiDocument,
  operation: ApiOperation,
  own: readonly OwnFixture[],
): Scaffold["refusal"] {
  const declared = operation.responses.find(({ status }) => status === String(refused));
  if (declared === undefined || Object.keys(declared.content).length === 0) {
    return undefined;
  }
  const found = own.find(({ fixture }) => fixture.response["status"] === refused);
  return {
    fixture: found?.fixture ?? fixtureFor(api, operation, String(refused)),
    handler: `get${pascal(operation.id)}MockHandler${String(refused)}`,
  };
}

/** The other fixtures in `fixtures/` that answer the scaffold's request with success, so it writes none of its own. */
function successesOf(
  root: string,
  { fixture: asked }: Pick<Scaffold, "fixture">,
  file: string,
): readonly string[] {
  return answering(root, asked.request, file)
    .filter(({ fixture }) => succeeds(fixture))
    .map((one) => one.file);
}

/** The fixtures that answer the scaffold's request with an error and would hide its fixture of success, or it them,
 * each with a body of its own to match: a refusal fixture mode then answers only for that body. */
function refusalsToMatch(root: string, scaffold: Scaffold, file: string): readonly string[] {
  const sent = JSON.stringify(scaffold.fixture.request.body);
  return answering(root, scaffold.fixture.request, file)
    .filter(({ fixture }) => {
      const { body } = fixture.request;
      return (
        !succeeds(fixture) &&
        typeof body === "object" &&
        body !== null &&
        !Array.isArray(body) &&
        Object.keys(body).length > 0 &&
        JSON.stringify(body) !== sent
      );
    })
    .map((one) => one.file);
}

/** Gives each fixture its own body as its `request.body_match`, its other lines as they were. */
function matchBodies(root: string, files: readonly string[]): void {
  for (const file of files) {
    const where = path.join(root, file);
    const record = objectOf(JSON.parse(readFileSync(where, "utf8")));
    const request = objectOf(record["request"]);
    const matched = { ...record, request: { ...request, body_match: request["body"] } };
    writeFileSync(where, `${JSON.stringify(matched, undefined, 2)}\n`);
  }
}

export { matchBodies, ownFixtures, refusalOf, refusalsToMatch, succeeds, successOf, successesOf };
