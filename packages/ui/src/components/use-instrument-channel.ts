/* useInstrumentChannel: synchronizes the active instrument or entity across browser tabs on a multi-monitor Citrix
 * desktop via BroadcastChannel, and automatically integrates with OpenFin / FDC3 (`window.fdc3`) when present. */

import { useEffect, useRef, useState } from "react";
import type { ZodType } from "zod";

/** Options for `useInstrumentChannel`. */
interface InstrumentChannelOptions<TInstrument> {
  /** Channel name (e.g. `"default"`, `"red"`, `"rates"`); `"default"` unless set. */
  readonly channel?: string | undefined;
  /** Validates incoming payloads before delivering them to state or `onReceive`. */
  readonly parse: ZodType<TInstrument> | ((raw: unknown) => TInstrument | undefined);
  /** Optional callback fired whenever another tab or FDC3 app broadcasts a valid instrument. */
  readonly onReceive?: ((instrument: TInstrument) => void) | undefined;
}

/** Return value of `useInstrumentChannel`. */
interface InstrumentChannelState<TInstrument> {
  /** Most recently received or broadcast instrument on this channel, or `null` before any message. */
  readonly current: TInstrument | null;
  /** Broadcasts `instrument` to sibling tabs (via `BroadcastChannel`) and to FDC3 if available. */
  readonly broadcast: (instrument: TInstrument) => void;
}

interface Fdc3Like {
  readonly broadcast: (context: Readonly<Record<string, unknown>>) => Promise<void> | void;
  readonly addContextListener: (
    contextType: string | null,
    handler: (context: unknown) => void,
  ) => Promise<{ readonly unsubscribe: () => void }> | { readonly unsubscribe: () => void };
}

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === "object" && value !== null;
}

function isFdc3Like(candidate: unknown): candidate is Fdc3Like {
  return (
    isRecord(candidate) &&
    typeof Reflect.get(candidate, "broadcast") === "function" &&
    typeof Reflect.get(candidate, "addContextListener") === "function"
  );
}

function readFdc3(): Fdc3Like | null {
  const candidate: unknown = Reflect.get(globalThis, "fdc3");
  return isFdc3Like(candidate) ? candidate : null;
}

function parsePayload<TInstrument>(
  raw: unknown,
  parse: InstrumentChannelOptions<TInstrument>["parse"],
): TInstrument | undefined {
  return typeof parse === "function" ? parse(raw) : parse.safeParse(raw).data;
}

function subscribeBroadcastChannel(
  name: string,
  onData: (raw: unknown) => void,
): (() => void) | undefined {
  if (typeof BroadcastChannel === "undefined") {
    return undefined;
  }
  const channel = new BroadcastChannel(name);
  channel.addEventListener("message", (event) => {
    onData(event.data);
  });
  return (): void => {
    channel.close();
  };
}

function subscribeFdc3(onData: (raw: unknown) => void): (() => void) | undefined {
  const fdc3 = readFdc3();
  if (fdc3 === null) {
    return undefined;
  }
  let cancelled = false;
  let unsubscribe: (() => void) | undefined = undefined;
  const attach = async (): Promise<void> => {
    const listener = await fdc3.addContextListener(null, onData);
    if (cancelled) {
      listener.unsubscribe();
    } else {
      unsubscribe = (): void => {
        listener.unsubscribe();
      };
    }
  };
  attach().catch(reportError);
  return (): void => {
    cancelled = true;
    unsubscribe?.();
  };
}

function publishValue(channelName: string, instrument: unknown): void {
  if (typeof BroadcastChannel !== "undefined") {
    const channel = new BroadcastChannel(channelName);
    // oxlint-disable-next-line unicorn/require-post-message-target-origin -- BroadcastChannel.postMessage takes only a message argument.
    channel.postMessage(instrument);
    channel.close();
  }
  const fdc3 = readFdc3();
  if (fdc3 !== null && isRecord(instrument)) {
    Promise.resolve(fdc3.broadcast({ type: "fdc3.instrument", ...instrument })).catch(reportError);
  }
}

/** Broadcasts and listens for selected instruments/entities across browser tabs (`BroadcastChannel`) and desktop
 * interop (`window.fdc3` when present). */
function useInstrumentChannel<TInstrument>({
  channel = "default",
  parse,
  onReceive,
}: InstrumentChannelOptions<TInstrument>): InstrumentChannelState<TInstrument> {
  const channelName = `basis-ui-channel:${channel}`;
  const [current, setCurrent] = useState<TInstrument | null>(null);
  const latest = useRef({ onReceive, parse });
  useEffect(() => {
    latest.current = { onReceive, parse };
  });

  useEffect(() => {
    const handle = (raw: unknown): void => {
      const value = parsePayload(raw, latest.current.parse);
      if (value !== undefined) {
        setCurrent(value);
        latest.current.onReceive?.(value);
      }
    };
    const stopChannel = subscribeBroadcastChannel(channelName, handle);
    const stopFdc3 = subscribeFdc3(handle);
    return (): void => {
      stopChannel?.();
      stopFdc3?.();
    };
  }, [channelName]);

  return {
    broadcast: (instrument) => {
      setCurrent(instrument);
      publishValue(channelName, instrument);
    },
    current,
  };
}

export { useInstrumentChannel };
export type { InstrumentChannelOptions, InstrumentChannelState };
