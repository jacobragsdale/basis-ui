/* When a chart's data was read, as its status line says it: in the firm's zone, or nothing when the source gave no
 * time. */

/** The zone the status line shows times in, the firm's. */
const timeZone = "America/New_York";
const microsPerMilli = 1000n;
const timeFormat = new Intl.DateTimeFormat("en-US", {
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
  minute: "2-digit",
  month: "2-digit",
  second: "2-digit",
  timeZone,
  year: "numeric",
});

/** Microseconds since the epoch as `YYYY-MM-DD HH:MM:SS` in New York. */
function statusTime(micros: bigint): string {
  const formatted = timeFormat.formatToParts(new Date(Number(micros / microsPerMilli)));
  const parts = new Map(formatted.map((part) => [part.type, part.value]));
  const part = (type: Intl.DateTimeFormatPartTypes): string => parts.get(type) ?? "";
  return `${part("year")}-${part("month")}-${part("day")} ${part("hour")}:${part("minute")}:${part("second")}`;
}

/** A time of zero means the source gave none. */
const noTime = 0n;

/** The status line's `as of`, when the source was read; empty when it gave no time, rather than another time. */
function asOfLine(micros: bigint | null): string {
  return micros === null || micros === noTime ? "" : `as of ${statusTime(micros)}`;
}

export { asOfLine };
