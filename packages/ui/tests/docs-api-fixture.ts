/* An app's API for the docs task's tests (docs-task.test.ts): a document with a list of trades, an enum, a `$ref` and an
 * operation that books a trade from a body, and the generated files the docs read the client's names from. */

import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const trade = {
  description: "A trade the desk booked.",
  properties: {
    desk: { $ref: "#/components/schemas/Desk" },
    face: {
      description: "The face amount traded, in dollars.",
      type: "number",
      "x-basis-format": { kind: "money" },
    },
    trade_date: { format: "date", type: "string" },
    trade_id: { type: "integer" },
  },
  required: ["trade_id", "trade_date", "desk"],
  type: "object",
};

/** A response or a body of JSON whose schema is `schema`, with its description. */
function jsonOf(
  schema: Readonly<Record<string, unknown>>,
  description = "",
): Readonly<Record<string, unknown>> {
  return { content: { "application/json": { schema } }, description };
}

const document = {
  components: {
    schemas: {
      Desk: { enum: ["Rates", "Credit"], type: "string" },
      Problem: { properties: { title: { type: "string" } }, type: "object" },
      Trade: trade,
    },
  },
  info: { title: "desk", version: "1.0.0" },
  openapi: "3.1.0",
  paths: {
    "/trades": {
      get: {
        description: "Every trade the desks booked this week.",
        operationId: "list_trades",
        parameters: [
          {
            description: "Only this desk's.",
            in: "query",
            name: "desk",
            schema: { $ref: "#/components/schemas/Desk" },
          },
        ],
        responses: {
          200: jsonOf(
            { items: { $ref: "#/components/schemas/Trade" }, type: "array" },
            "Successful Response",
          ),
          503: jsonOf(
            { $ref: "#/components/schemas/Problem" },
            "service-unavailable: A service is unavailable",
          ),
        },
        summary: "Trades",
      },
      post: {
        operationId: "book_trade",
        requestBody: jsonOf({ $ref: "#/components/schemas/Trade" }),
        responses: { 201: jsonOf({ $ref: "#/components/schemas/Trade" }, "Booked") },
        summary: "Book a trade",
      },
    },
  },
};

/** The generated client's files, as far as the docs read them: the hook and request function, the mock handlers, and
 * one model. */
const generated: Readonly<Record<string, string>> = {
  "client.msw.ts": [
    "export const getListTradesMockHandler = () => {};",
    "export const getListTradesMockHandler200 = () => {};",
    "export const getListTradesMockHandler503 = () => {};",
    "",
  ].join("\n"),
  "client.ts": "export const listTrades = async () => [];\nexport function useListTrades() {}\n",
  "model/trade.zod.ts": "export const Trade = {};\n",
};

/** Writes the document and the generated files into the app at `app`. */
function writeApi(app: string): void {
  writeFileSync(path.join(app, "openapi.json"), JSON.stringify(document));
  for (const [file, text] of Object.entries(generated)) {
    const target = path.join(app, "src/api/generated", file);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, text);
  }
}

export { writeApi };
