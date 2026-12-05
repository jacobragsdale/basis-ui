/* How stale a time is: "4 min. ago", through `Intl.RelativeTimeFormat`, and whether it has passed a threshold, for
 * the state that shows when a query's data was current. */

interface AgeOptions {
  /** The instant to measure from; now by default. */
  readonly now?: Temporal.Instant | undefined;
  /** The zone whose calendar counts days, weeks and months, America/New_York, the display zone, by default. */
  readonly timeZone?: string | undefined;
}

const defaultZone = "America/New_York";

interface RelativeTimeOptions extends AgeOptions {
  /** The locale to write in; US English by default. */
  readonly locale?: string | undefined;
  /** `Intl.RelativeTimeFormat`'s style; `"short"` by default, which writes "4 min. ago". */
  readonly style?: Intl.RelativeTimeFormatStyle | undefined;
}

interface StaleOptions extends AgeOptions {
  /** How old a time may be before it is stale. */
  readonly threshold: Temporal.Duration | Temporal.DurationLike;
}

const secondsPerMinute = 60;
const secondsPerHour = 3600;
const secondsPerDay = 86_400;

/** Whole seconds from `then` to `now`, and none for a time in the future, such as one a skewed clock wrote. */
function ageSeconds(then: Temporal.Instant, now: Temporal.Instant): number {
  return Math.max(0, Math.trunc(now.since(then).total("seconds")));
}

/** The calendar days between two instants' dates in `timeZone`: 1 from any time on Thursday to any on Friday. */
function calendarDays(then: Temporal.Instant, now: Temporal.Instant, timeZone: string): number {
  const day = (instant: Temporal.Instant): Temporal.PlainDate =>
    instant.toZonedDateTimeISO(timeZone).toPlainDate();
  return day(then).until(day(now), { largestUnit: "days" }).days;
}

/** The relative-time formats made so far, by locale and style: a status line that ticks each minute, or a table of
 * times, would make one each time otherwise. Bounded, as a page may name any locale. */
const relativeCacheSize = 64;
const relativeFormats = new Map<string, Intl.RelativeTimeFormat>();

/** `Intl.RelativeTimeFormat` for `locale` and `style`, made once. */
function relativeFormat(
  locale: string,
  style: Intl.RelativeTimeFormatStyle,
): Intl.RelativeTimeFormat {
  const key = `${locale}|${style}`;
  const cached = relativeFormats.get(key);
  if (cached !== undefined) {
    return cached;
  }
  const made = new Intl.RelativeTimeFormat(locale, { numeric: "auto", style });
  if (relativeFormats.size >= relativeCacheSize) {
    relativeFormats.clear();
  }
  relativeFormats.set(key, made);
  return made;
}

/** How long ago `then` was, in the largest whole unit up to days: "now", "45 sec. ago", "4 min. ago", "2 hr. ago",
 * then, from a day on, by the dates on `timeZone`'s calendar, "yesterday" for the day before and "3 days ago". Units
 * below a day are cut, never rounded, so 4 minutes 59 seconds is "4 min. ago". */
function relativeTime(
  then: Temporal.Instant,
  {
    locale = "en-US",
    now = Temporal.Now.instant(),
    style = "short",
    timeZone = defaultZone,
  }: RelativeTimeOptions = {},
): string {
  const format = relativeFormat(locale, style);
  const seconds = ageSeconds(then, now);
  if (seconds < secondsPerMinute) {
    return format.format(-seconds, "second");
  }
  if (seconds < secondsPerHour) {
    return format.format(-Math.trunc(seconds / secondsPerMinute), "minute");
  }
  if (seconds < secondsPerDay) {
    return format.format(-Math.trunc(seconds / secondsPerHour), "hour");
  }
  return format.format(-Math.max(1, calendarDays(then, now, timeZone)), "day");
}

/** Whether `then` is older than `threshold`. A time exactly at the threshold is not yet stale. A threshold of weeks,
 * months or years is counted on `timeZone`'s calendar, from `then`. */
function isStale(
  then: Temporal.Instant,
  { now = Temporal.Now.instant(), threshold, timeZone = defaultZone }: StaleOptions,
): boolean {
  const limit = then.toZonedDateTimeISO(timeZone).add(Temporal.Duration.from(threshold));
  return Temporal.Instant.compare(now, limit.toInstant()) > 0;
}

export { isStale, relativeTime };
export type { AgeOptions, RelativeTimeOptions, StaleOptions };
