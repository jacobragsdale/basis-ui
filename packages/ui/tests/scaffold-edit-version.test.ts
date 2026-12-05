/* Which field of an edit's body `vp run new form` holds out of sight as the record's version, and sends back as it
 * read it: one the record always holds, and never as null, since what the form sends must be what the body requires
 * for the page to pass tsc. scaffold-edit.test.ts writes such a form and runs the app's checks on it. */

import { describe, expect, test } from "vite-plus/test";

import { versionOf } from "#preset/scaffold-edit.ts";
import { fieldsOf } from "#preset/scaffold-fields.ts";
import type { Field } from "#preset/scaffold-fields.ts";

/** The fields of an object of `properties`, `required` among them. */
function fields(
  properties: Readonly<Record<string, unknown>>,
  required: readonly string[],
): readonly Field[] {
  return fieldsOf({}, { properties, required, type: "object" }).fields;
}

const body = fields({ reason: { type: "string" }, version: { type: "integer" } }, [
  "reason",
  "version",
]);

describe(versionOf, () => {
  test("is the body's version that the record holds, always and never as null", () => {
    const record = fields({ trade_id: { type: "integer" }, version: { type: "integer" } }, [
      "trade_id",
      "version",
    ]);
    expect(versionOf(body, record)?.name).toBe("version");
  });

  test.each([
    ["may leave it out", { version: { type: "integer" } }, []],
    ["may hold it as null", { version: { type: ["integer", "null"] } }, ["version"]],
    [
      "may hold it as null, as an anyOf",
      { version: { anyOf: [{ type: "integer" }, { type: "null" }] } },
      ["version"],
    ],
    ["holds it as text", { version: { type: "string" } }, ["version"]],
  ])("is none where the record %s", (_name, properties, required) => {
    expect(versionOf(body, fields(properties, required))).toBeUndefined();
  });
});
