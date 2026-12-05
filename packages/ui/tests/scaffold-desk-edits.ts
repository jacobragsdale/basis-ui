/* The parts of the desk's document (scaffold-desk-api.ts) that round 2 of the trials asked for (step 9.26), with the
 * responses every operation of it writes alike: a trade's GET, and a PATCH of it that names its version, whose form
 * opens on the trade; a PUT of a desk's limit that no GET reads; and a list of trades, whose GET of one names their
 * key. */

const problem = (description: string): unknown => ({
  content: {
    "application/problem+json": { schema: { $ref: "#/components/schemas/Problem" } },
  },
  description,
});
const json = (reference: string, description = "Successful Response"): unknown => ({
  content: { "application/json": { schema: { $ref: `#/components/schemas/${reference}` } } },
  description,
});

const side = { $ref: "#/components/schemas/Side" };

const tradeId = {
  in: "path",
  name: "trade_id",
  required: true,
  schema: { title: "Trade Id", type: "integer" },
};

const editSchemas = {
  DeskLimit: {
    properties: { limit: { minimum: 0, title: "Limit", type: "number" } },
    required: ["limit"],
    title: "DeskLimit",
    type: "object",
  },
  /* An amendment of a trade, which names the version it was made on: the form holds that out of sight, starts the
   * price, the cutoff, the side and the memo at the trade's, a price the trade may hold as null, and leaves the reason,
   * which the trade does not hold, to the trader. Its descriptions are the API's, for its clients. */
  TradeAmendment: {
    properties: {
      cutoff: { format: "time", title: "Cutoff", type: "string" },
      memo: { title: "Memo", type: "string" },
      price: {
        description: "Per 100 of face, as a decimal.",
        title: "Price",
        type: "number",
        "x-basis-format": { kind: "price32", step: "quarter" },
      },
      reason: { minLength: 1, title: "Reason", type: "string" },
      side,
      version: {
        description: "The version of the trade the amendment was made on, as the trade gave it.",
        title: "Version",
        type: "integer",
      },
    },
    required: ["version", "price", "cutoff", "side", "reason"],
    title: "TradeAmendment",
    type: "object",
  },
};

/** `PATCH /trades/{trade_id}`, beside `GET /trades/{trade_id}`, which reads the trade it amends. */
const amendTrade = {
  operationId: "amend_trade",
  parameters: [tradeId],
  requestBody: {
    content: { "application/json": { schema: { $ref: "#/components/schemas/TradeAmendment" } } },
    required: true,
  },
  responses: {
    "200": json("Trade"),
    "409": problem("stale-trade: The trade has changed since the version the amendment names"),
    "422": {
      content: {
        "application/problem+json": { schema: { $ref: "#/components/schemas/ValidationProblem" } },
      },
      description: "invalid-request: The request is not valid",
    },
  },
  summary: "Amend Trade",
};

const editPaths = {
  "/trades/{trade_id}": {
    get: {
      operationId: "get_trade",
      parameters: [tradeId],
      responses: { "200": json("Trade"), "404": problem("unknown-trade: No trade has that id") },
      summary: "Get Trade",
    },
    patch: amendTrade,
  },
  // A change of a desk's limit, which no GET reads, so its form cannot open on it.
  "/desks/{desk_id}/limit": {
    put: {
      operationId: "set_desk_limit",
      parameters: [{ ...tradeId, name: "desk_id", schema: { title: "Desk Id", type: "integer" } }],
      requestBody: {
        content: { "application/json": { schema: { $ref: "#/components/schemas/DeskLimit" } } },
        required: true,
      },
      responses: { "200": json("DeskLimit") },
      summary: "Set Desk Limit",
    },
  },
  "/trades": {
    get: {
      operationId: "list_trades",
      responses: {
        "200": {
          content: {
            "application/json": {
              schema: { items: { $ref: "#/components/schemas/Trade" }, type: "array" },
            },
          },
          description: "Successful Response",
        },
      },
      summary: "List Trades",
    },
  },
};

export { editPaths, editSchemas, json, problem, side };
