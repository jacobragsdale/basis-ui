/* The base app's Arrow fixture: 1,000 positions over four desks, made from a fixed seed so that every base app holds
 * the same rows and the positions task's hidden check can name their totals. Each number column carries its display
 * format in its field's metadata under `basis.format`, as basis's datasets do, so parallax's grid shows a market value
 * as money without the page choosing a format. */

import {
  Field,
  Float64,
  Int32,
  RecordBatch,
  Schema,
  Struct,
  Table,
  Utf8,
  makeData,
  tableToIPC,
  vectorFromArray,
} from "apache-arrow";
import type { Data, Vector } from "apache-arrow";

const rows = 1000;
const seed = 20_261_204;
const desks = ["Rates", "Credit", "Munis", "Agency"] as const;
const bonds = [
  { cusip: "91282CJL6", issuer: "US Treasury", sector: "Treasury" },
  { cusip: "912810TV0", issuer: "US Treasury", sector: "Treasury" },
  { cusip: "3135G0X24", issuer: "Fannie Mae", sector: "Agency" },
  { cusip: "3130AXQK7", issuer: "Federal Home Loan Banks", sector: "Agency" },
  { cusip: "037833DX5", issuer: "Apple Inc", sector: "Corporate" },
  { cusip: "46647PCH7", issuer: "JPMorgan Chase", sector: "Corporate" },
  { cusip: "594918CB8", issuer: "Microsoft Corp", sector: "Corporate" },
  { cusip: "64971XQM3", issuer: "New York City", sector: "Municipal" },
  { cusip: "13063DRK6", issuer: "State of California", sector: "Municipal" },
] as const;

/** The money format a column of dollars declares. */
const dollars = JSON.stringify({ currency: "USD", decimals: 0, kind: "money" });
const price32 = JSON.stringify({ kind: "price32", step: "quarter" });

/** Park and Miller's minimal standard generator, whose sequence a seed fixes: each state is the one before times
 * 48,271, modulo the prime 2^31 - 1, and each draw a fraction of that prime. */
const multiplier = 48_271;
const modulus = 2_147_483_647;

function generator(start: number): () => number {
  let state = start % modulus;
  return (): number => {
    state = (state * multiplier) % modulus;
    return state / modulus;
  };
}

/** A face is 1 to 50 million; a price 90 to 110 in 32nds; a day's move up to half a point either way, in 32nds. */
const million = 1_000_000;
const faces = 50;
const lowestPrice = 90;
const thirtySeconds = 32;
const priceSteps = 640;
const moveSteps = 33;
const percent = 100;

interface Position {
  readonly position_id: number;
  readonly desk: string;
  readonly cusip: string;
  readonly issuer: string;
  readonly sector: string;
  readonly face: number;
  readonly price: number;
  readonly market_value: number;
  readonly pnl_day: number;
}

function pick<TItem>(items: readonly TItem[], random: () => number): TItem {
  const item = items[Math.floor(random() * items.length)];
  if (item === undefined) {
    throw new Error("pick took an empty list");
  }
  return item;
}

/** One position: a face of 1 to 50 million, a price of 90 to 110 in 32nds, and a day's P&L of up to half a point. */
function position(positionId: number, random: () => number): Position {
  const bond = pick(bonds, random);
  const face = (1 + Math.floor(random() * faces)) * million;
  const price = lowestPrice + Math.floor(random() * priceSteps) / thirtySeconds;
  const move = (Math.floor(random() * moveSteps) - Math.floor(moveSteps / 2)) / thirtySeconds;
  return {
    cusip: bond.cusip,
    desk: pick(desks, random),
    face,
    issuer: bond.issuer,
    market_value: (face * price) / percent,
    pnl_day: (face * move) / percent,
    position_id: positionId,
    price,
    sector: bond.sector,
  };
}

/** Every position, in the order of their ids. */
function positions(): readonly Position[] {
  const random = generator(seed);
  return Array.from({ length: rows }, (_unused, index) => position(index + 1, random));
}

/** Each desk's market value, and every desk's, as the positions task's check reads them. */
function marketValueTotals(): Readonly<Record<string, number>> {
  const totals: Record<string, number> = { all: 0 };
  for (const row of positions()) {
    totals[row.desk] = (totals[row.desk] ?? 0) + row.market_value;
    totals["all"] = (totals["all"] ?? 0) + row.market_value;
  }
  return totals;
}

/** Each column's name, its Arrow type, its values, and the display format it declares. */
function columns(all: readonly Position[]): readonly {
  readonly name: string;
  readonly vector: Vector;
  readonly format?: string;
}[] {
  const text = (read: (row: Position) => string): Vector =>
    vectorFromArray(
      all.map((row) => read(row)),
      new Utf8(),
    );
  const number = (read: (row: Position) => number): Vector =>
    vectorFromArray(
      all.map((row) => read(row)),
      new Float64(),
    );
  return [
    {
      name: "position_id",
      vector: vectorFromArray(
        all.map((row) => row.position_id),
        new Int32(),
      ),
    },
    { name: "desk", vector: text((row) => row.desk) },
    { name: "cusip", vector: text((row) => row.cusip) },
    { name: "issuer", vector: text((row) => row.issuer) },
    { name: "sector", vector: text((row) => row.sector) },
    { format: dollars, name: "face", vector: number((row) => row.face) },
    { format: price32, name: "price", vector: number((row) => row.price) },
    { format: dollars, name: "market_value", vector: number((row) => row.market_value) },
    { format: dollars, name: "pnl_day", vector: number((row) => row.pnl_day) },
  ];
}

/** The positions as an Arrow IPC stream: one record batch, every column non-null. */
function positionsStream(): Uint8Array {
  const all = positions();
  const made = columns(all);
  const fields = made.map(
    ({ name, vector, format }) =>
      new Field(
        name,
        vector.type,
        false,
        new Map(format === undefined ? [] : [["basis.format", format]]),
      ),
  );
  const schema = new Schema(fields);
  const struct = makeData({
    children: made.flatMap(({ vector }): readonly Data[] => vector.data),
    length: all.length,
    nullCount: 0,
    type: new Struct(fields),
  });
  return tableToIPC(new Table(new RecordBatch(schema, struct)), "stream");
}

export { marketValueTotals, positions, positionsStream };
export type { Position };
