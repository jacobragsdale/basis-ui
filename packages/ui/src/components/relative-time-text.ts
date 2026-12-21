/* How long ago a time was, in words, as RelativeTime and QueryState's age write it. */

const secondsPerMinute = 60;
const minutesPerHour = 60;
const hoursPerDay = 24;
/** The age under which a time is "just now", in seconds, either way. */
const justNow = 45;

/** An age as a count of the largest unit it fills, rounded: 90 minutes as 2 hours. */
function largestUnit(seconds: number): { readonly count: number; readonly unit: string } {
  const minutes = Math.round(seconds / secondsPerMinute);
  if (minutes < minutesPerHour) {
    return { count: minutes, unit: "minute" };
  }
  const hours = Math.round(seconds / secondsPerMinute / minutesPerHour);
  return hours < hoursPerDay
    ? { count: hours, unit: "hour" }
    : {
        count: Math.round(seconds / secondsPerMinute / minutesPerHour / hoursPerDay),
        unit: "day",
      };
}

/** How long before `now` the instant was, as "5 minutes ago", or how long after, as "5 minutes from now"; with `short`,
 * "5m" or "in 5m". */
function relativeTime(
  instant: Temporal.Instant,
  { now, short = false }: { readonly now: Temporal.Instant; readonly short?: boolean },
): string {
  const seconds = Math.round((now.epochMilliseconds - instant.epochMilliseconds) / 1000);
  if (Math.abs(seconds) < justNow) {
    return short ? "now" : "just now";
  }
  const { count, unit } = largestUnit(Math.abs(seconds));
  if (short) {
    const age = `${String(count)}${unit.charAt(0)}`;
    return seconds > 0 ? age : `in ${age}`;
  }
  return `${String(count)} ${unit}${count === 1 ? "" : "s"} ${seconds > 0 ? "ago" : "from now"}`;
}

export { relativeTime };
