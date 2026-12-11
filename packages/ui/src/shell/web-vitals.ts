/* Sampled Web Vitals reporting for BasisApp: observes slow interactions (INP >= 200 ms), unexpected layout shifts
 * (CLS >= 0.05), and long animation frames (LoAF blocking > 100 ms) through PerformanceObserver and forwards them to
 * Telemetry without adding any third-party dependency. */

import type { Telemetry } from "./telemetry.ts";

/** Minimum interaction duration reported to telemetry as a slow INP event, in milliseconds. */
const slowInteractionMs = 200;
/** Minimum unexpected layout shift reported to telemetry. */
const notableShift = 0.05;
/** Multiplier turning CLS fraction into integer milli-units for telemetry.timing. */
const clsScale = 1000;
/** Minimum blocking duration of a Long Animation Frame reported to telemetry, in milliseconds. */
const slowLoafBlockingMs = 100;

function readNumber(entry: PerformanceEntry, key: string): number {
  const value: unknown = Reflect.get(entry, key);
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function readBoolean(entry: PerformanceEntry, key: string): boolean {
  return Reflect.get(entry, key) === true;
}

function observe(
  options: PerformanceObserverInit,
  onEntries: (entries: readonly PerformanceEntry[]) => void,
): PerformanceObserver | null {
  if (typeof PerformanceObserver === "undefined") {
    return null;
  }
  try {
    const observer = new PerformanceObserver((list) => {
      onEntries(list.getEntries());
    });
    observer.observe(options);
    return observer;
  } catch {
    return null;
  }
}

/** Observes slow interactions (`web.inp`), unexpected layout shifts (`web.cls`), and long animation frames (`web.loaf`)
 * and reports them to `telemetry.timing`. Safe in environments without `PerformanceObserver`. */
function reportWebVitals(telemetry: Telemetry): () => void {
  const observers = [
    observe({ buffered: true, type: "event" }, (entries) => {
      for (const entry of entries) {
        if (entry.duration >= slowInteractionMs) {
          telemetry.timing("web.inp", entry.duration, { interaction: entry.name });
        }
      }
    }),
    observe({ buffered: true, type: "layout-shift" }, (entries) => {
      for (const entry of entries) {
        const value = readNumber(entry, "value");
        if (!readBoolean(entry, "hadRecentInput") && value >= notableShift) {
          telemetry.timing("web.cls", Math.round(value * clsScale));
        }
      }
    }),
    observe({ buffered: true, type: "long-animation-frame" }, (entries) => {
      for (const entry of entries) {
        const blocking = readNumber(entry, "blockingDuration");
        if (blocking > slowLoafBlockingMs) {
          telemetry.timing("web.loaf", blocking, { duration: Math.round(entry.duration) });
        }
      }
    }),
  ];
  return (): void => {
    for (const observer of observers) {
      observer?.disconnect();
    }
  };
}

export { reportWebVitals };
