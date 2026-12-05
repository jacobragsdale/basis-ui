import { readFileSync } from "node:fs";

import { describe, expect, test } from "vite-plus/test";
import { z } from "zod";

import { bpsText, price32Text } from "#components/num-text.ts";
import type { NumericValue } from "#components/num-text.ts";
import { FormatError, createFormatter } from "#index.ts";
import type { Format, FormatErrorReason, Formatter } from "#index.ts";

// Written by parallax's Rust formatter; see packages/parallax/crates/parallax-engine/tests/format_fixtures.rs.
const fixtures = new URL(
  "../../parallax/crates/parallax-engine/tests/fixtures/format.json",
  import.meta.url,
);

const formatSchema = z.strictObject({
  abbreviate: z.enum(["K", "M", "B"]).nullable(),
  bps: z.boolean(),
  decimals: z.number().nullable(),
  negative: z.enum(["minus", "parentheses"]),
  percent: z.boolean(),
  precision: z.enum(["seconds", "milliseconds", "microseconds"]),
  suffixes: z.enum(["amount", "par"]),
  thirtySeconds: z.enum(["thirty-seconds", "halves", "quarters", "eighths"]).nullable(),
  thousands: z.boolean().nullable(),
  zone: z.string().nullable(),
});

const floatValueSchema = z.union([z.number(), z.enum(["NaN", "inf", "-inf"])]);

const caseSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("float"), text: z.string(), value: floatValueSchema }),
  z.object({
    kind: z.literal("decimal"),
    scale: z.number(),
    text: z.string(),
    unscaled: z.string(),
  }),
  z.object({ kind: z.literal("integer"), text: z.string(), value: z.string() }),
  z.object({ days: z.number(), kind: z.literal("date"), text: z.string() }),
  z.object({
    kind: z.literal("timestamp"),
    micros: z.string(),
    text: z.string(),
    zoned: z.boolean(),
  }),
]);

const groupSchema = z.object({ cases: z.array(caseSchema), format: formatSchema });

const fixturesSchema = z.object({ groups: z.array(groupSchema) });

type Case = z.infer<typeof caseSchema>;

const fixtureText: unknown = JSON.parse(readFileSync(fixtures, "utf8"));
const { groups } = fixturesSchema.parse(fixtureText);

function floatOf(value: z.infer<typeof floatValueSchema>): number {
  switch (value) {
    case "NaN": {
      return Number.NaN;
    }
    case "inf": {
      return Number.POSITIVE_INFINITY;
    }
    case "-inf": {
      return Number.NEGATIVE_INFINITY;
    }
    default: {
      return value;
    }
  }
}

function input(item: Case): string {
  switch (item.kind) {
    case "float": {
      return String(item.value);
    }
    case "decimal": {
      return `${item.unscaled}e-${String(item.scale)}`;
    }
    case "integer": {
      return item.value;
    }
    case "date": {
      return `day ${String(item.days)}`;
    }
    case "timestamp": {
      return `${item.micros}µs${item.zoned ? " zoned" : ""}`;
    }
    default: {
      throw new TypeError("The fixture case has an unknown kind.");
    }
  }
}

/** What the formatter writes for a fixture case's value. */
function formatted(formatter: Formatter, item: Case): string {
  switch (item.kind) {
    case "float": {
      return formatter.float(floatOf(item.value));
    }
    case "decimal": {
      return formatter.decimal(BigInt(item.unscaled), item.scale);
    }
    case "integer": {
      return formatter.integer(BigInt(item.value));
    }
    case "date": {
      return formatter.date(item.days);
    }
    case "timestamp": {
      return formatter.timestamp(BigInt(item.micros), item.zoned);
    }
    default: {
      throw new TypeError("The fixture case has an unknown kind.");
    }
  }
}

/** Why `createFormatter` refuses a format, or `undefined` if it accepts it. */
function refusalOf(format: Format): FormatErrorReason | undefined {
  try {
    createFormatter(format);
  } catch (error) {
    if (error instanceof FormatError) {
      return error.reason;
    }
    throw error;
  }
  return undefined;
}

/** Each case as one line, `INPUT = TEXT`, so a group's cases compare as one list and a failure shows every line that
 * differs, with its input. */
function lines(cases: readonly Case[], text: (item: Case) => string): readonly string[] {
  return cases.map((item) => `${input(item)} = ${text(item)}`);
}

test("the fixtures hold groups, each with cases", () => {
  expect(groups.length).toBeGreaterThan(0);
  expect(groups.filter((group) => group.cases.length === 0)).toStrictEqual([]);
});

describe("the Rust formatter's fixtures", () => {
  test.each(groups.map((group) => [JSON.stringify(group.format), group] as const))(
    "format %s",
    (_name, group) => {
      const formatter = createFormatter(group.format);
      expect(lines(group.cases, (item) => formatted(formatter, item))).toStrictEqual(
        lines(group.cases, (item) => item.text),
      );
    },
  );
});

/** A number case's value as the number components take it: a double. Decimal and integer cases go through the
 * formatter's own paths, which parallax takes for Arrow's Decimal128 and integer columns, and no component takes them. */
function componentValue(item: Case): NumericValue | undefined {
  switch (item.kind) {
    case "float": {
      return floatOf(item.value);
    }
    case "decimal":
    case "integer":
    case "date":
    case "timestamp": {
      return undefined;
    }
    default: {
      throw new TypeError("The fixture case has an unknown kind.");
    }
  }
}

/** Each fixture group in basis points or 32nds, which Bps and Price32 write, with its cases they can take. */
const componentGroups = groups.flatMap((group) => {
  const cases = group.cases.flatMap((item) => {
    const value = componentValue(item);
    return value === undefined ? [] : [{ text: item.text, value }];
  });
  return group.format.bps || group.format.thirtySeconds !== null
    ? [[JSON.stringify(group.format), group.format, cases] as const]
    : [];
});

/** What Bps or Price32 shows for `value` in `format`. */
function componentText(format: z.infer<typeof formatSchema>, value: NumericValue): string {
  return format.thirtySeconds === null
    ? bpsText(value, {
        decimals: format.decimals ?? undefined,
        negative: format.negative,
        thousands: format.thousands ?? undefined,
      }).text
    : price32Text(value, { precision: format.thirtySeconds }).text;
}

/** What the grid writes, as Price32 writes it: with a minus only, never in parentheses. */
function componentExpected(format: z.infer<typeof formatSchema>, text: string): string {
  return format.thirtySeconds !== null &&
    format.negative === "parentheses" &&
    /^\(.*\)$/u.test(text)
    ? `-${text.slice(1, -1)}`
    : text;
}

describe("Bps and Price32 read as the grid does", () => {
  test("the fixtures hold groups in basis points and in 32nds, each with cases they take", () => {
    expect(componentGroups.length).toBeGreaterThan(0);
    expect(componentGroups.filter((group) => group[2].length === 0)).toStrictEqual([]);
  });

  test.each(componentGroups)("format %s", (_name, format, cases) => {
    expect(
      cases.map(({ value }) => `${String(value)} = ${componentText(format, value)}`),
    ).toStrictEqual(
      cases.map(({ text, value }) => `${String(value)} = ${componentExpected(format, text)}`),
    );
  });
});

describe("formats that cannot be used", () => {
  test.each([
    [{ decimals: 31 }, "too-many-decimals"],
    [{ decimals: -1 }, "too-many-decimals"],
    [{ decimals: 1.5 }, "too-many-decimals"],
    [{ abbreviate: "K", percent: true }, "percent-and-abbreviation"],
    [{ bps: true, percent: true }, "two-styles"],
    [{ abbreviate: "M", thirtySeconds: "eighths" }, "two-styles"],
    [{ bps: true, thirtySeconds: "halves" }, "two-styles"],
    [{ zone: "Mars/Olympus_Mons" }, "unknown-zone"],
  ] as const)("%o is refused as %s", (format, reason) => {
    expect(() => createFormatter(format)).toThrow(FormatError);
    expect(refusalOf(format)).toBe(reason);
  });
});

test("integers given as numbers must be safe", () => {
  const formatter = createFormatter();
  expect(formatter.integer(1234)).toBe("1,234");
  expect(() => formatter.integer(2 ** 60)).toThrow(RangeError);
});

test("booleans read as Excel writes them", () => {
  const formatter = createFormatter();
  expect([formatter.boolean(true), formatter.boolean(false)]).toEqual(["TRUE", "FALSE"]);
});
