/* An interactive TypeScript-only demo. Generate simple illustrative data in the
 * preview directory so it can never substitute for the scale harness's fixtures. */
import { DateDay, Decimal, Int64 } from "apache-arrow";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Batch } from "#prototype/ipc.ts";
import type { Key } from "#prototype/source.ts";
import { benchKeys } from "./harness/protocol.ts";
import type { BenchDataset } from "./harness/protocol.ts";
import { serve } from "./serve.ts";

const site = path.join(import.meta.dirname, "harness/dist/ts");
const data = path.join(site, "data");
const rows = 250_000;
const digits = 20;
const midpoint = 0.5;
const money = new Decimal(2, digits);
const symbols = 7500;
const firstDay = 20_089;
const year = 365;
const principal = 30_000_000;
const pnlRange = 60_000;

function series(read: (row: number) => Key): Key[] {
  return Array.from({ length: rows }, (_value, row) => read(row));
}

function choose(labels: string[]): Key[] {
  return series(() => labels[Math.floor(Math.random() * labels.length)] ?? null);
}

function portfolio(batch: Batch): void {
  batch.add("fund", choose(["Atlas", "Birch", "Cobalt", "Delta"]));
  batch.add("strategy", choose(["Income", "Macro", "Relative value"]));
  batch.add("sector", choose(["Energy", "Banking", "Health", "Industrials", "Utilities"]));
  batch.add("asset_class", choose(["Bond", "Equity", "Future", "Option"]));
  batch.add(
    "ticker",
    series(() => `SYM${String(Math.floor(Math.random() * symbols))}`),
  );
}

function write(dataset: BenchDataset): void {
  const batch = new Batch();
  batch.add(
    benchKeys[dataset],
    series((row) => row + 1),
    { type: new Int64() },
  );
  portfolio(batch);
  if (dataset === "positions") {
    batch.add(
      "market_value_usd",
      series(() => Math.floor(Math.random() * principal)),
      { type: money },
    );
    batch.add(
      "daily_pnl_usd",
      series(() => Math.floor((Math.random() - midpoint) * pnlRange)),
      { type: money },
    );
  } else {
    batch.add(
      "trade_date",
      series((row) => firstDay + (row % year)),
      { type: new DateDay() },
    );
    batch.add("side", choose(["Buy", "Sell"]));
    batch.add(
      "quantity",
      series(() => Math.floor(Math.random() * principal)),
      { type: money },
    );
  }
  writeFileSync(path.join(data, `${dataset}-${String(rows)}.arrows`), batch.bytes(rows));
}

mkdirSync(data, { recursive: true });
write("trades");
write("positions");
const { url } = await serve(site, data);
for (const dataset of Object.keys(benchKeys)) {
  process.stdout.write(`TypeScript ${dataset}   ${url}/?dataset=${dataset}&rows=${String(rows)}\n`);
}
