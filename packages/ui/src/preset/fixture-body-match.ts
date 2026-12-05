/* Whether a fixture's `body_match` can match a body its operation takes, by the app's `openapi.json`: the operation
 * takes a JSON body, `body_match` names only fields that body declares, each with a value its schema accepts, and the
 * request's own `body`, where the fixture holds one, holds `body_match`'s values, so the fixture answers what it shows.
 * Each problem is one `ERROR` line that ends with its fix. */

import { fixtureProblem } from "#fixtures/load.ts";
import { bodyMatches } from "#fixtures/body-match.ts";
import type { LoadedFixture } from "#fixtures/record.ts";

import { resolved } from "./api-operations.ts";
import { objectOf } from "./openapi-walk.ts";
import type { Operation } from "./fixture-document.ts";
import { schemaIssues } from "./schema-check.ts";

/** The fields a body's schema declares, by name, its `$ref`s followed and an `allOf`'s parts joined. */
function declaredFields(
  document: Readonly<Record<string, unknown>>,
  schema: unknown,
): Readonly<Record<string, unknown>> {
  const held = resolved(document, schema);
  const parts: readonly unknown[] = Array.isArray(held["allOf"]) ? held["allOf"] : [];
  return Object.fromEntries([
    ...Object.entries(objectOf(held["properties"])),
    ...parts.flatMap((part) => Object.entries(declaredFields(document, part))),
  ]);
}

/** A line of the fixture check's for `fixture`: its reason, and for a fixture in `fixtures/`, `fix`. */
function matchLine(fixture: LoadedFixture, reason: string, fix: string): string {
  return fixture.source === "fixture"
    ? `ERROR ${fixture.file}: ${reason}; ${fix}.`
    : fixtureProblem(fixture.source, fixture.file, reason);
}

/** Why `bodyMatch` does not fit the body `operation` takes: a field it does not declare, or a value its schema
 * refuses. */
function bodyMatchMisfits(
  fixture: LoadedFixture,
  operation: Operation & { readonly body: Readonly<Record<string, unknown>> },
  bodyMatch: Readonly<Record<string, unknown>>,
): string[] {
  const fields = declaredFields(operation.document, operation.body);
  const names = Object.keys(fields);
  const undeclared = Object.keys(bodyMatch).filter((name) => !Object.hasOwn(fields, name));
  if (names.length > 0 && undeclared.length > 0) {
    const reason = `request.body_match names ${undeclared.join(", ")}, which operation ${operation.id}'s body does not declare in openapi.json`;
    return [matchLine(fixture, reason, `name fields its body declares, of ${names.join(", ")}`)];
  }
  const picked = { properties: fields, type: "object" };
  return schemaIssues(operation.document, picked, bodyMatch).map((issue) =>
    matchLine(
      fixture,
      `request.body_match is not what operation ${operation.id}'s body takes in openapi.json: ${issue}`,
      "correct the value, as a request the page sends would hold it",
    ),
  );
}

/** Why a fixture's `body_match` cannot match a body its operation takes, one line for each thing wrong. */
function bodyMatchProblems(fixture: LoadedFixture, operation: Operation): string[] {
  const { body_match: bodyMatch, body } = fixture.record.request;
  if (bodyMatch === undefined) {
    return [];
  }
  if (operation.body === undefined) {
    const reason = `request.body_match names a body, but operation ${operation.id} takes no JSON body in openapi.json`;
    return [matchLine(fixture, reason, "remove body_match")];
  }
  const shown =
    body === undefined || bodyMatches(bodyMatch, body)
      ? []
      : [
          matchLine(
            fixture,
            "request.body does not hold body_match's values, so the fixture would not answer the body it shows",
            "make request.body hold each of body_match's keys with its value, or remove request.body",
          ),
        ];
  return [
    ...bodyMatchMisfits(fixture, { ...operation, body: operation.body }, bodyMatch),
    ...shown,
  ];
}

export { bodyMatchProblems };
