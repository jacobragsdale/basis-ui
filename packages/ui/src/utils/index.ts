/* `@basis/ui/utils`: minimal browser/data utilities (CSV export/parse, typed object helpers, timing). */

export { entries, fromEntries, keys, mapValues, omit, pick, type Entry } from "./objects.ts";
export {
  debounce,
  rafThrottle,
  sleep,
  throttle,
  type ControlledFunction,
  type DebouncedFunction,
  type Edge,
  type ThrottledFunction,
  type TimingOptions,
} from "./timing.ts";
export { downloadBlob, toCsv, toTsv, type Cell, type Column } from "./export.ts";
export { parseCsv, type CsvReading, type CsvRecord } from "./parse-csv.ts";

/** Deterministic JSON stringify (sorted keys) for structural equality checks. */
function stableStringify(value: unknown): string {
  return JSON.stringify(value, (_key, item: unknown) => {
    if (item !== null && typeof item === "object" && !Array.isArray(item)) {
      const sorted: Record<string, unknown> = {};
      for (const key of Object.keys(item).toSorted()) {
        sorted[key] = Reflect.get(item, key);
      }
      return sorted;
    }
    return item;
  });
}

export { stableStringify };
