/* The text `DateTime` shows, through the formatter, so a time reads as it does in parallax's grid: an instant in New
 * York time unless another zone is named, a wall-clock time as stored, and a date as it is, never through a zone.
 * Values arrive as Temporal's types or as the ISO 8601 text APIs send: with an offset or `Z` it is an instant, with a
 * bracketed zone and no offset an instant in that zone, a bare date a date, and anything else a wall-clock time.
 *
 * Bad data never breaks the page it is on: text that is not ISO 8601, and a zone the platform does not know, show the
 * formatter's dash for an undefined result, as `Num` does for NaN, with the reason as the title. */

import {
  FormatError,
  createFormatter,
  defaultZone,
  nullText,
  outOfRangeText,
  undefinedText,
} from "#format/format.ts";
import type { Formatter, TimePrecision } from "#format/format.ts";

/** A time as APIs send it, or as Temporal holds it. `null` and `undefined` show the formatter's text for null. */
type DateTimeValue =
  | Temporal.Instant
  | Temporal.ZonedDateTime
  | Temporal.PlainDateTime
  | Temporal.PlainDate
  | string
  | null
  | undefined;

/** Which part of a time to show: both, the date in the display zone, or the time. A date shows itself whichever. */
type DateTimePart = "date-time" | "date" | "time";

interface DateTimeFormat {
  /** The IANA zone instants are shown in; New York unless set. */
  readonly zone?: string | undefined;
  /** The sub-second digits shown; whole seconds unless set. */
  readonly precision?: TimePrecision | undefined;
  /** The part shown: the date and time, the date in the display zone, or the time; both unless set. */
  readonly show?: DateTimePart | undefined;
  /** Appends the short time-zone label (such as `ET` or `UTC`) after the shown time for instants.
   * @default false */
  readonly showZone?: boolean | undefined;
}

/** What `DateTime` renders: its text, the machine-readable value for `<time dateTime>`, and the full instant for its
 * title. */
interface ShownTime {
  readonly text: string;
  readonly dateTime: string | undefined;
  readonly title: string | undefined;
}

const nanosPerMicro = 1000n;
const noNanos = 0n;
const oneMicro = 1n;
const msPerDay = 86_400_000;
const formatterCacheSize = 32;
/** Each zone's formatter, or the reason a zone the platform does not know has none, kept too: a column of times in a
 * misspelt zone would otherwise build and throw a formatter for every cell. */
const formatters = new Map<string, Formatter | string>();
/** What ends ISO 8601 text that names an instant: `Z` or a UTC offset, then any bracketed annotations. Every text
 * `Temporal.Instant.from` takes ends so, so text that does not is never handed to it to throw. */
const endsWithOffset =
  /(?:[zZ]|[+-]\d{2}(?::?\d{2}(?::?\d{2}(?:[.,]\d{1,9})?)?)?)(?:\[[^\]]*\])*$/u;

/** A formatter for a zone and precision, or the reason the formatter's `FormatError` gives for a zone the platform
 * does not know. */
function madeFormatter(zone: string, precision: TimePrecision): Formatter | string {
  try {
    return createFormatter({ precision, zone });
  } catch (error) {
    if (error instanceof FormatError) {
      return error.message;
    }
    throw error;
  }
}

/** The formatter for a zone and precision, made once: each builds a time zone formatter. For a zone the platform does
 * not know, the reason, which the formatter's `FormatError` gives, also found once. */
function formatterFor(zone: string, precision: TimePrecision): Formatter | string {
  const key = `${zone} ${precision}`;
  const cached = formatters.get(key);
  if (cached !== undefined) {
    return cached;
  }
  if (formatters.size >= formatterCacheSize) {
    formatters.clear();
  }
  const made = madeFormatter(zone, precision);
  formatters.set(key, made);
  return made;
}

/** Microseconds since the epoch, rounded toward the past, so a time is never shown later than it happened. */
function microsOf(nanoseconds: bigint): bigint {
  const micros = nanoseconds / nanosPerMicro;
  return nanoseconds % nanosPerMicro < noNanos ? micros - oneMicro : micros;
}

/** Why text is no time: it names the text and the forms it may take. */
function notATime(text: string): string {
  return `"${text}" is not an ISO 8601 date or time, such as 2026-11-06, 2026-11-06T14:30:00Z or 2026-11-06T09:30:00-05:00.`;
}

/** ISO 8601 text with an offset as the instant it names, or `undefined` for text without one, which is not tried. */
function instantOf(text: string): Temporal.Instant | undefined {
  if (!endsWithOffset.test(text)) {
    return undefined;
  }
  try {
    return Temporal.Instant.from(text);
  } catch {
    return undefined;
  }
}

/** ISO 8601 text as the Temporal value it names, or `undefined` for anything else. */
function temporalOf(
  text: string,
):
  | Temporal.Instant
  | Temporal.PlainDate
  | Temporal.PlainDateTime
  | Temporal.ZonedDateTime
  | undefined {
  try {
    if (/^[+-]?\d{4,6}-\d{2}-\d{2}$/u.test(text)) {
      return Temporal.PlainDate.from(text);
    }
    // Without an offset, a bracketed zone, or a wall-clock time.
    return (
      instantOf(text) ??
      (text.includes("[") ? Temporal.ZonedDateTime.from(text) : Temporal.PlainDateTime.from(text))
    );
  } catch {
    return undefined;
  }
}

/** What a time that cannot be shown shows: the dash for an undefined result, with the reason as its title. */
function unshown(reason: string): ShownTime {
  return { dateTime: undefined, text: undefinedText, title: reason };
}

/** One part of the formatter's `YYYY-MM-DD hh:mm:ss` text. */
function partOf(text: string, show: DateTimePart): string {
  if (show === "date-time" || text === outOfRangeText) {
    return text;
  }
  const [date = text, time = text] = text.split(" ");
  return show === "date" ? date : time;
}

function dateShown(date: Temporal.PlainDate, formatter: Formatter): ShownTime {
  const days = date.toZonedDateTime("UTC").epochMilliseconds / msPerDay;
  return { dateTime: date.toString(), text: formatter.date(days), title: undefined };
}

function wallClockShown(
  time: Temporal.PlainDateTime,
  formatter: Formatter,
  show: DateTimePart,
): ShownTime {
  const micros = microsOf(time.toZonedDateTime("UTC").epochNanoseconds);
  return {
    dateTime: time.toString(),
    text: partOf(formatter.timestamp(micros, false), show),
    title: `${time.toString()}, with no time zone`,
  };
}

/** Concise time-zone label for display beside an instant: `ET` for New York, `UTC` for UTC, else the short zone. */
function shortZone(instant: Temporal.Instant, zone: string): string {
  if (zone === defaultZone) {
    return "ET";
  }
  if (zone === "UTC" || zone === "Etc/UTC") {
    return "UTC";
  }
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    timeZoneName: "short",
  }).formatToParts(new Date(instant.epochMilliseconds));
  return parts.find((part) => part.type === "timeZoneName")?.value ?? zone;
}

interface ShowTimeOptions {
  readonly formatter: Formatter;
  readonly show: DateTimePart;
  readonly showZone: boolean;
}

function instantShown(instant: Temporal.Instant, options: ShowTimeOptions): ShownTime {
  const { formatter, show, showZone } = options;
  const base = partOf(formatter.timestamp(microsOf(instant.epochNanoseconds), true), show);
  const text =
    showZone && show !== "date" && base !== outOfRangeText
      ? `${base} ${shortZone(instant, formatter.zone)}`
      : base;
  return {
    dateTime: instant.toString(),
    text,
    title: instant.toZonedDateTimeISO(formatter.zone).toString(),
  };
}

/** A Temporal value through the formatter, by its kind. */
function timeShown(
  time: Temporal.Instant | Temporal.PlainDate | Temporal.PlainDateTime | Temporal.ZonedDateTime,
  options: ShowTimeOptions,
): ShownTime {
  if (time instanceof Temporal.PlainDate) {
    return dateShown(time, options.formatter);
  }
  if (time instanceof Temporal.PlainDateTime) {
    return wallClockShown(time, options.formatter, options.show);
  }
  return instantShown(time instanceof Temporal.ZonedDateTime ? time.toInstant() : time, options);
}

/** A time as `DateTime` shows it. Text that is not ISO 8601, and an unknown zone, show the dash for an undefined
 * result, the reason as the title. */
function dateTimeShown(value: DateTimeValue, format: DateTimeFormat = {}): ShownTime {
  if (value === null || value === undefined) {
    return { dateTime: undefined, text: nullText, title: undefined };
  }
  const formatter = formatterFor(format.zone ?? defaultZone, format.precision ?? "seconds");
  if (typeof formatter === "string") {
    return unshown(formatter);
  }
  const time = typeof value === "string" ? temporalOf(value) : value;
  return time === undefined
    ? unshown(notATime(String(value)))
    : timeShown(time, {
        formatter,
        show: format.show ?? "date-time",
        showZone: format.showZone === true,
      });
}

/** The date ISO 8601 text names as `DateTime` shows it, in its default zone: a date as it is, a wall-clock time's own
 * date, and an instant's date in New York, so `2026-11-10T01:30:00Z` is 9 November. `undefined` for text that is not
 * ISO 8601. */
function shownDate(text: string): Temporal.PlainDate | undefined {
  const time = temporalOf(text);
  if (time === undefined || time instanceof Temporal.PlainDate) {
    return time;
  }
  if (time instanceof Temporal.PlainDateTime) {
    return time.toPlainDate();
  }
  const instant = time instanceof Temporal.ZonedDateTime ? time.toInstant() : time;
  return instant.toZonedDateTimeISO(defaultZone).toPlainDate();
}

export { dateTimeShown, instantOf, shownDate };
export type { DateTimeFormat, DateTimePart, DateTimeValue, ShownTime };
