// Exact decimal digit strings for the formatter: a double's digits, and rounding half away from zero.

/** Doubles are binary: a power of two scales a double's bits. */
const binary = 2n;
/** A double is a sign bit, 11 bits of exponent biased by 1023, and 52 bits of fraction. */
const fractionBits = 52n;
const exponentBits = 11n;
const exponentBias = 1023;
/** A normal double's fraction sits below an implicit leading 1, which is 2^52 in its integer mantissa. */
const implicitOne = binary ** fractionBits;
/** 2^-k is 5^k × 10^-k, so a negative power of two has the digits of a power of five. */
const halving = 5n;
/** Excel rounds a double to 15 significant digits. */
const significantDigits = 15;
/** One unit in the last place of a digit string. */
const lastPlace = 1n;

/** One buffer for reading a double's bits, reused by every call: the formatter reads one per cell. */
const scratch = new DataView(new ArrayBuffer(Float64Array.BYTES_PER_ELEMENT));

/** A positive finite double as an integer mantissa and a binary exponent: the value is `mantissa × 2^exponent`. */
function binaryParts(value: number): [mantissa: bigint, exponent: number] {
  scratch.setFloat64(0, value);
  const bits = scratch.getBigUint64(0);
  const biased = Number((bits / implicitOne) % binary ** exponentBits);
  const fraction = bits % implicitOne;
  // A subnormal, whose biased exponent is 0, has no implicit leading 1 and shares the smallest normal exponent.
  const mantissa = biased === 0 ? fraction : fraction + implicitOne;
  return [mantissa, Math.max(biased, 1) - exponentBias - Number(fractionBits)];
}

/** Adds one to a decimal digit string. */
function increment(digits: string): string {
  return (BigInt(digits) + lastPlace).toString().padStart(digits.length, "0");
}

/** `fifteenDigits` through the double's exact value in BigInt: exact for every double, and slow for a small one, whose
 * exact value has hundreds of digits. */
function exactFifteenDigits(value: number): [digits: string, exp: number] {
  const [mantissa, exp2] = binaryParts(value);
  // With a negative exponent, mantissa × 2^exp2 equals mantissa × 5^-exp2 × 10^exp2.
  const [exact, exp10] =
    exp2 >= 0
      ? [(mantissa * binary ** BigInt(exp2)).toString(), 0]
      : [(mantissa * halving ** BigInt(-exp2)).toString(), exp2];
  if (exact.length <= significantDigits) {
    return [exact, exp10];
  }
  const kept = exact.slice(0, significantDigits);
  const up = (exact[significantDigits] ?? "0") >= "5";
  return [up ? increment(kept) : kept, exp10 + exact.length - significantDigits];
}

/** One more digit than is kept, whose last says how to round the rest. */
const guardDigits = significantDigits + 1;
/** Sixteen digits that a carry may have made from 9,999,999,999,999,99x: the BigInt path keeps them apart. */
const carried = `1${"0".repeat(significantDigits)}`;

/** `fifteenDigits` from the double's 16 significant digits, correctly rounded by `toExponential`, or `undefined` where
 * they cannot decide: the 16th digit holds the rest of the exact value, in tenths of the 15th digit, to within half a
 * tenth, so a 16th digit of 0 to 3 rounds down and 6 to 9 up, whichever way a tie at the 16th went, while 4 and 5 lie
 * too near half, and a carry to `carried` hides how the exact value began. */
function quickFifteenDigits(value: number): [digits: string, exp: number] | undefined {
  const written = value.toExponential(significantDigits);
  const mark = written.indexOf("e");
  const sixteen = `${written.charAt(0)}${written.slice(2, mark)}`;
  const guard = sixteen.charAt(significantDigits);
  if (sixteen.length !== guardDigits || guard === "4" || guard === "5" || sixteen === carried) {
    return undefined;
  }
  const kept = sixteen.slice(0, significantDigits);
  const exp = Number(written.slice(mark + 1)) - (significantDigits - 1);
  return [guard > "5" ? increment(kept) : kept, exp];
}

/** The exact decimal digits of a positive finite double rounded to 15 significant digits, half away from zero: the
 * value is `digits × 10^exp`. Most doubles are read from their 16 digits; those whose 16th digit lies near half are
 * read from their exact value, as every one once was, so the result is the same for every double. */
function fifteenDigits(value: number): [digits: string, exp: number] {
  return quickFifteenDigits(value) ?? exactFifteenDigits(value);
}

/** Drops the last `shift` digits of a digit string, rounding half away from zero. */
function dropDigits(digits: string, shift: number): string {
  if (shift > digits.length) {
    return "0";
  }
  const kept = digits.slice(0, digits.length - shift) || "0";
  return (digits[digits.length - shift] ?? "0") >= "5" ? increment(kept) : kept;
}

/** Rounds `digits × 10^exp` to `places` decimals, half away from zero, and returns the result scaled by `10^places`
 * as a digit string without leading zeros. */
function roundHalfAway(digits: string, exp: number, places: number): string {
  const target = -places;
  const out = exp >= target ? digits + "0".repeat(exp - target) : dropDigits(digits, target - exp);
  return out.replace(/^0+/u, "") || "0";
}

function groupThousands(whole: string): string {
  return whole.replaceAll(/\B(?=(?:\d{3})+$)/gu, ",");
}

export { exactFifteenDigits, fifteenDigits, groupThousands, roundHalfAway };
