/* A time of day as a desk types it, read forgivingly into a `Temporal.PlainTime`: `9:30`, `09:30`, `930`, `0930`,
 * `9.30`, `9` and `9:30 pm`, and with seconds, where the field takes them, `9:30:15` or `093015`. It is written back
 * in 24 hours, `09:30` or `09:30:15`. The time is the desk's wall-clock time, New York's; it carries no zone. The
 * arrow keys step it by whole minutes, held within the field's earliest and latest times. */

/** A time read from typed text, or why it cannot be read. */
type TimeReading =
  | { readonly ok: true; readonly value: Temporal.PlainTime }
  | { readonly ok: false; readonly reason: string };

/** What a time field takes: seconds or not, and its earliest and latest times. */
interface TimeRules {
  readonly seconds: boolean;
  readonly min: Temporal.PlainTime | undefined;
  readonly max: Temporal.PlainTime | undefined;
}

const hoursPerHalfDay = 12;
const lastHour = 23;
const lastMinute = 59;
const secondsPerMinute = 60;
const secondsPerHour = 3600;
const secondsPerDay = 86_400;
/** Digits alone hold seconds past this many: `0930` is an hour and minutes, `93015` holds seconds too. */
const hourAndMinuteDigits = 4;

/** Hours, minutes and seconds apart, `9:30` or `9.30:15`. */
const separated = /^(?<hour>\d{1,2})[.:](?<minute>\d{2})(?:[.:](?<second>\d{2}))?$/u;
/** Digits alone: an hour, `9`; an hour and minutes, `930` or `0930`; or with seconds, `93015` or `093015`. */
const digitsOnly = /^\d{1,6}$/u;
/** `am` or `pm` at the end, with or without its space and points: `9:30pm`, `9:30 p.m.`, `9 a`. */
const meridiem = /\s*(?<half>[ap])\.?\s*(?:m\.?)?$/u;

interface Parts {
  readonly hour: number;
  readonly minute: number;
  readonly second: number;
  readonly hasSeconds: boolean;
}

/** Digits alone as an hour, minutes and seconds: the last two are seconds only past four digits. */
function digitParts(digits: string): Parts {
  if (digits.length <= 2) {
    return { hasSeconds: false, hour: Number(digits), minute: 0, second: 0 };
  }
  const hasSeconds = digits.length > hourAndMinuteDigits;
  const minutesAt = digits.length - (hasSeconds ? hourAndMinuteDigits : 2);
  return {
    hasSeconds,
    hour: Number(digits.slice(0, minutesAt)),
    minute: Number(digits.slice(minutesAt, minutesAt + 2)),
    second: hasSeconds ? Number(digits.slice(minutesAt + 2)) : 0,
  };
}

/** The hour, minutes and seconds of a time's text without its `am` or `pm`, or `undefined` for another shape. */
function partsOf(text: string): Parts | undefined {
  if (digitsOnly.test(text)) {
    return digitParts(text);
  }
  const groups = separated.exec(text)?.groups;
  if (groups === undefined) {
    return undefined;
  }
  const { second } = groups;
  return {
    hasSeconds: second !== undefined,
    hour: Number(groups["hour"]),
    minute: Number(groups["minute"]),
    second: Number(second ?? "0"),
  };
}

/** The hour of the day in 24 hours, from a 12-hour clock's hour and its half, or `undefined` past 12. */
function hourOfDay(hour: number, half: string | undefined): number | undefined {
  if (half === undefined) {
    return hour;
  }
  if (hour < 1 || hour > hoursPerHalfDay) {
    return undefined;
  }
  return (hour % hoursPerHalfDay) + (half === "p" ? hoursPerHalfDay : 0);
}

/** The time the parts name, the hour on a 12-hour clock when `half` is `a` or `p`, or `undefined` past the day's. */
function clockTime(parts: Parts, half: string | undefined): Temporal.PlainTime | undefined {
  const hour = hourOfDay(parts.hour, half);
  if (
    hour === undefined ||
    hour > lastHour ||
    parts.minute > lastMinute ||
    parts.second > lastMinute
  ) {
    return undefined;
  }
  return new Temporal.PlainTime(hour, parts.minute, parts.second);
}

function refuse(reason: string): TimeReading {
  return { ok: false, reason };
}

/** A time as the field writes it: `09:30`, or `09:30:15` where it takes seconds. */
function timeText(time: Temporal.PlainTime, seconds: boolean): string {
  return time.toString({ smallestUnit: seconds ? "second" : "minute" });
}

/** Reads a typed time of day: `9:30`, `0930`, `930`, `9.30`, `14:05`, `9`, `9:30 pm` and `12 am`, and with
 * `seconds`, `9:30:15` or `093015`. Refuses another shape, an hour past 23 (or past 12 with `am` or `pm`), minutes or
 * seconds past 59, and seconds in a field without them, each with the reason a field shows. */
function parseTimeOfDay(text: string, seconds = false): TimeReading {
  const trimmed = text.trim().toLowerCase();
  const example = seconds ? "09:30:00, 093000" : "09:30, 930";
  const half = meridiem.exec(trimmed)?.groups?.["half"];
  const parts = partsOf(trimmed.replace(meridiem, ""));
  if (parts === undefined) {
    return refuse(`"${text}" is not a time of day: write it as ${example} or 9:30 pm.`);
  }
  if (parts.hasSeconds && !seconds) {
    return refuse(`"${text}" has seconds: this field takes hours and minutes, such as 09:30.`);
  }
  const time = clockTime(parts, half);
  return time === undefined
    ? refuse(`"${text}" is not a time of day: a day runs from 00:00 to 23:59.`)
    : { ok: true, value: time };
}

/** Why the field cannot take a time, outside its earliest or latest, or `undefined` when it can. */
function whyNotInRange(time: Temporal.PlainTime, rules: TimeRules): string | undefined {
  const shown = timeText(time, rules.seconds);
  if (rules.min !== undefined && Temporal.PlainTime.compare(time, rules.min) < 0) {
    return `${shown} is before ${timeText(rules.min, rules.seconds)}, the earliest time this field takes.`;
  }
  if (rules.max !== undefined && Temporal.PlainTime.compare(time, rules.max) > 0) {
    return `${shown} is after ${timeText(rules.max, rules.seconds)}, the latest time this field takes.`;
  }
  return undefined;
}

/** Reads a typed time and holds it to the field's rules. */
function readTime(text: string, rules: TimeRules): TimeReading {
  const reading = parseTimeOfDay(text, rules.seconds);
  if (!reading.ok) {
    return reading;
  }
  const reason = whyNotInRange(reading.value, rules);
  return reason === undefined ? reading : refuse(reason);
}

function secondsOf(time: Temporal.PlainTime): number {
  return time.hour * secondsPerHour + time.minute * secondsPerMinute + time.second;
}

function timeAt(seconds: number): Temporal.PlainTime {
  return Temporal.PlainTime.from({
    hour: Math.floor(seconds / secondsPerHour),
    minute: Math.floor((seconds % secondsPerHour) / secondsPerMinute),
    second: seconds % secondsPerMinute,
  });
}

/** The time an arrow key steps to: Up to the next whole multiple of `step` minutes after `from`, Down to the one
 * before, held within the field's times and the day's; from no time, Up goes to the earliest and Down to the latest. */
function steppedTime(
  from: Temporal.PlainTime | null,
  {
    direction,
    step,
    rules,
  }: { readonly direction: 1 | -1; readonly step: number; readonly rules: TimeRules },
): Temporal.PlainTime {
  const low = rules.min === undefined ? 0 : secondsOf(rules.min);
  const high = rules.max === undefined ? secondsPerDay - secondsPerMinute : secondsOf(rules.max);
  if (from === null) {
    return timeAt(direction === 1 ? low : high);
  }
  const size = step * secondsPerMinute;
  const at = secondsOf(from);
  const next =
    direction === 1 ? (Math.floor(at / size) + 1) * size : (Math.ceil(at / size) - 1) * size;
  return timeAt(Math.min(Math.max(next, low), high));
}

export { parseTimeOfDay, readTime, steppedTime, timeText, whyNotInRange };
export type { TimeReading, TimeRules };
