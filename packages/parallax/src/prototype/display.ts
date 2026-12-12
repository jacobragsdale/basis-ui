import { createFormatter } from "@basis/ui";
import { DataType, Uint8 } from "apache-arrow";
import type { LayoutFormat } from "#layout/layout.ts";
import type { ResultColumn } from "./aggregate.ts";
import type { Batch } from "./ipc.ts";
import type { Key } from "./source.ts";

const base = 10n;
const digits = 38n;
const maxDecimal = base ** digits;
const abbreviations = { thousands: "K", millions: "M", billions: "B" } as const;
const currencies = new Set(["usd", "eur", "gbp", "jpy", "chf", "cad", "aud", "utc"]);
const units = new Map([
  ["local", "local"],
  ["bps", "bp"],
  ["bp", "bp"],
  ["pct", "%"],
]);
const upper = new Set(
  "id ytm ytw dv01 cs01 ir01 cusip isin figi oas nav fx otc cds sofr ccy".split(" "),
);

function readable(name: string): string {
  const parts = name.split("_").filter(Boolean);
  const last = parts.at(-1) ?? "";
  const unit = currencies.has(last) ? last.toUpperCase() : units.get(last);
  const suffix = unit !== undefined && parts.length > 1 ? ` (${unit})` : "";
  if (suffix) {
    parts.pop();
  }
  const words = parts
    .map((word) => (upper.has(word) ? word.toUpperCase() : word.replace(/^pnl$/u, "P&L")))
    .join(" ");
  const title = /[A-Z ]/u.test(name)
    ? name
    : words.slice(0, 1).toUpperCase() + words.slice(1) + suffix;
  return title;
}
function titleOf(
  name: string,
  type: DataType,
  { zone, title = readable(name) }: { zone: string; title?: string | undefined },
): string {
  if (DataType.isTimestamp(type) && type.timezone !== null) {
    const place = zone.split("/").at(-1)?.replaceAll("_", " ") ?? zone;
    return `${title.replace(/ \(UTC\)$/u, "")} (${place})`;
  }
  return title;
}

const standard = createFormatter();
const precise = createFormatter({ precision: "microseconds" });
function formatter(format: LayoutFormat | null | undefined): ReturnType<typeof createFormatter> {
  if (!format) {
    return standard;
  }
  const step = format.thirty_seconds;
  return createFormatter({
    ...format,
    abbreviate: format?.abbreviate ? abbreviations[format.abbreviate] : null,
    thirtySeconds: step === "thirty_seconds" ? "thirty-seconds" : step,
  });
}

function basic(type: DataType, write: ReturnType<typeof createFormatter>): (value: Key) => string {
  if (DataType.isDate(type)) {
    return (value) => (value === null ? "" : write.date(Number(value)));
  }
  if (DataType.isBool(type)) {
    return (value) => (value === null ? "" : write.boolean(Boolean(value)));
  }
  if (DataType.isDecimal(type)) {
    return (value) => (value === null ? "" : write.decimal(BigInt(value), type.scale));
  }
  if (DataType.isFloat(type)) {
    return (value) => (value === null ? "" : write.float(Number(value)));
  }
  return (value) => String(value ?? "");
}

function copyTime(write: ReturnType<typeof createFormatter>): ReturnType<typeof createFormatter> {
  return write === standard
    ? precise
    : createFormatter({ zone: write.zone, precision: "microseconds" });
}
function show(column: ResultColumn, copy = false): (value: Key) => string {
  const { type } = column;
  const write = formatter(column.format);
  if (DataType.isTimestamp(type)) {
    const time = copy ? copyTime(write) : write;
    return (value) => (value === null ? "" : time.timestamp(BigInt(value), type.timezone !== null));
  }
  if (DataType.isInt(type)) {
    return (value) => (value === null ? "" : write.integer(BigInt(value)));
  }
  return basic(type, write);
}
function overflow(value: Key): boolean {
  return typeof value === "bigint" && (value >= maxDecimal || value <= -maxDecimal);
}

function clearOverflow(flags: number[], values: Key[]): void {
  for (const [index, flag] of flags.entries()) {
    if (flag) {
      values[index] = null;
    }
  }
}
function markOverflow(
  batch: Batch,
  { type, name }: ResultColumn,
  { values, metadata }: { values: Key[]; metadata: Record<string, string> },
): number[] {
  const flags = DataType.isDecimal(type) ? values.map((value) => Number(overflow(value))) : [];
  if (flags.includes(1)) {
    batch.add(`${name}#flag`, flags, { metadata, role: "flag", type: new Uint8() });
    clearOverflow(flags, values);
  }
  return flags;
}
function writeColumn(
  batch: Batch,
  column: ResultColumn,
  window: { index: number; rows: number[] },
): void {
  const { name, type, split, title } = column;
  const metadata = { "parallax.index": String(window.index) };
  const tags = {
    ...metadata,
    "parallax.title": title,
    ...(split === undefined ? {} : { "parallax.split": split }),
  };
  const values = window.rows.map(column.read);
  const display = show(column);
  const flags = markOverflow(batch, column, { values, metadata });
  batch.add(name, values, { metadata: tags, role: "value", type });
  batch.add(
    `${name}#text`,
    values.map((value, index) => (flags[index] === 1 ? "overflow" : display(value))),
    { metadata, role: "text" },
  );
  if (DataType.isTimestamp(type)) {
    batch.add(`${name}#copy`, values.map(show(column, true)), { metadata, role: "copy" });
  }
}

export { show, titleOf, writeColumn };
