/* The table `vp run new table` writes marks a text column whose field names an identifier, so it sorts by code point,
 * `037833100` before `912828XB1`, and leaves every other column to sort as people read it. The key that names a record,
 * which a table's `getRowId` and a page's title take, and the price a form reads in 32nds, are read from the schema. */

import { describe, expect, test } from "vite-plus/test";

import type { ApiOperation } from "#preset/api-operations.ts";
import { fieldsOf } from "#preset/scaffold-fields.ts";
import { primaryKey, rowReaders } from "#preset/scaffold-keys.ts";
import { columnLine } from "#preset/scaffold-view.ts";

function textField(
  name: string,
  kind: "text" | "number" = "text",
): Parameters<typeof columnLine>[0] {
  return {
    description: undefined,
    format: undefined,
    formatKind: undefined,
    kind,
    label: name,
    long: false,
    name,
    nullable: false,
    options: [],
    price32: false,
    rate: false,
    required: true,
  };
}

test.each(["id", "security_id", "cusip", "isin", "sedol", "issuer_cusip", "tradeId"])(
  "a text column named %s sorts as an identifier",
  (name) => {
    expect(columnLine(textField(name))).toContain("identifier: true");
  },
);

test.each([
  ["issuer", "text"],
  ["paid", "text"],
  ["security_id", "number"],
] as const)("the column %s, of %s, sorts as people read it", (name, kind) => {
  expect(columnLine(textField(name, kind))).not.toContain("identifier");
});

/** A field a record always holds, of `kind`. */
function held(name: string, kind: "text" | "number" = "number"): Parameters<typeof columnLine>[0] {
  return textField(name, kind);
}

/** The key of a record of `model` with a required number of each name, where no GET names one. */
function keyName(names: readonly string[], model?: string): string | undefined {
  return primaryKey(
    names.map((name) => held(name)),
    { model, parameters: [] },
  )?.field.name;
}

/** A GET at `template` taking each path parameter of `parameters` and answering a Trade. */
function getOf(id: string, template: string, parameters: readonly string[]): ApiOperation {
  return {
    body: undefined,
    id,
    method: "GET",
    parameters: parameters.map((name) => ({
      example: undefined,
      in: "path",
      name,
      required: true,
      schema: {},
    })),
    responses: [
      {
        content: { "application/json": { $ref: "#/components/schemas/Trade" } },
        description: "",
        status: "200",
      },
    ],
    summary: undefined,
    template,
  };
}

/** Whether a number field of `name` and `schema` reads as a price in 32nds. */
function priced(name: string, schema: Readonly<Record<string, unknown>>): boolean | undefined {
  return fieldsOf({}, { properties: { [name]: { type: "number", ...schema } }, type: "object" })
    .fields[0]?.price32;
}

describe("the key that names a record", () => {
  test("is the property a GET of one record names in its path, over every other identifier", () => {
    const key = primaryKey([held("desk_id"), held("trade_id"), held("cusip", "text")], {
      model: "Trade",
      parameters: [{ name: "trade_id", reader: "GET /trades/{trade_id}" }],
    });
    expect([key?.field.name, key?.why]).toStrictEqual([
      "trade_id",
      "GET /trades/{trade_id} reads one by it",
    ]);
  });

  test("is id where the schema requires it, else the model's own id, else the one identifier", () => {
    expect(keyName(["book_id", "id"], "Position")).toBe("id");
    expect(keyName(["desk_id", "trade_id"], "Trade")).toBe("trade_id");
    expect(keyName(["security_id", "quantity"], "Position")).toBe("security_id");
    expect(keyName(["book_id", "security_id"], "Position")).toBeUndefined();
  });

  test("is no field the record may leave out or hold as null", () => {
    const optional = { ...held("id"), required: false };
    const nullable = { ...held("trade_id"), nullable: true };
    expect(primaryKey([optional, nullable], { model: "Trade", parameters: [] })).toBeUndefined();
  });

  test("names a row of a list by the GET at its path and one parameter more", () => {
    const document = {
      components: {
        schemas: { Trade: { properties: { trade_id: { type: "integer" } }, type: "object" } },
      },
      paths: {},
    };
    const list = getOf("list_trades", "/trades", []);
    const one = getOf("trade", "/trades/{trade_id}", ["trade_id"]);
    const deeper = getOf("trade_legs", "/trades/{trade_id}/legs/{leg}", ["trade_id", "leg"]);
    const api = {
      document,
      operations: new Map([list, one, deeper].map((item) => [item.id, item])),
    };
    expect(rowReaders(api, list, { items: {} })).toStrictEqual([
      { name: "trade_id", reader: "GET /trades/{trade_id}" },
    ]);
  });
});

describe("a price in 32nds", () => {
  test.each([
    ["price", { "x-basis-format": { kind: "price32", step: "quarter" } }],
    ["price", { format: "price32" }],
    ["price_32nds", {}],
    ["clean_price_32", {}],
    ["priceIn32nds", {}],
    ["px32", {}],
  ])("is read from %s %j", (name, schema) => {
    expect(priced(name, schema)).toBe(true);
  });

  test.each([
    ["price", {}],
    ["fx_price", {}],
    ["price32", { "x-basis-format": { decimals: 2, kind: "number" } }],
  ])("is not read from %s %j, which may be a decimal price", (name, schema) => {
    expect(priced(name, schema)).toBe(false);
  });
});
