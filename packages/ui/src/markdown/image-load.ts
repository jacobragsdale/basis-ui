/* Concurrency-gated, MIME-validated Blob fetching and viewport observation for Markdown archive images. */

import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";

const maxConcurrentLoads = 3;
const scrollMargin = "200px";

const noop = (): void => {
  // No cleanup required.
};

/** Blob MIME types safe inside `<img>` (never navigated to as top-level documents). */
const safeBlobTypes = new Set([
  "image/avif",
  "image/gif",
  "image/jpeg",
  "image/png",
  "image/svg+xml",
  "image/webp",
]);

/** Async image loader for authenticated relative archive paths (e.g. via TanStack Query's fetchQuery). */
type LoadImageFn = (path: string, signal: AbortSignal) => Promise<Blob>;

type BlobState =
  | { readonly status: "idle" }
  | { readonly status: "loading" }
  | { readonly status: "ready"; readonly url: string }
  | { readonly status: "error" };

let activeLoads = 0;
const loadQueue: (() => void)[] = [];

/** Acquires one of the 3 concurrent HTTP/1.1 image fetch slots, respecting abort signals. */
async function acquireLoadSlot(signal: AbortSignal): Promise<void> {
  if (activeLoads < maxConcurrentLoads) {
    activeLoads += 1;
    return;
  }
  const { promise, reject, resolve } = Promise.withResolvers<boolean>();
  const grant = (): void => {
    activeLoads += 1;
    resolve(true);
  };
  const onAbort = (): void => {
    const idx = loadQueue.indexOf(grant);
    if (idx !== -1) {
      loadQueue.splice(idx, 1);
    }
    reject(new DOMException("Aborted", "AbortError"));
  };
  signal.addEventListener("abort", onAbort, { once: true });
  loadQueue.push(() => {
    signal.removeEventListener("abort", onAbort);
    grant();
  });
  await promise;
}

/** Releases one image fetch slot and wakes the next queued request. */
function releaseLoadSlot(): void {
  activeLoads = Math.max(0, activeLoads - 1);
  loadQueue.shift()?.();
}

/** Loads one archive image blob under the concurrency gate and validates its MIME type. */
async function fetchSafeImageBlob(
  loadImage: LoadImageFn,
  path: string,
  signal: AbortSignal,
): Promise<Blob | undefined> {
  await acquireLoadSlot(signal);
  try {
    const blob = await loadImage(path, signal);
    const mime = blob.type.split(";", 1)[0]?.trim().toLowerCase() ?? "";
    return safeBlobTypes.has(mime) ? blob : undefined;
  } finally {
    releaseLoadSlot();
  }
}

/** Whether real IntersectionObserver viewport callbacks run (false in happy-dom). */
function supportsObserver(): boolean {
  if (typeof navigator !== "undefined" && navigator.userAgent.includes("HappyDOM")) {
    return false;
  }
  return typeof IntersectionObserver !== "undefined";
}

/** Observes when an element approaches the viewport (including inside nested scroll containers). */
function useNearViewport(enabled: boolean): readonly [RefObject<HTMLSpanElement | null>, boolean] {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [visible, setVisible] = useState(() => !enabled || !supportsObserver());
  useEffect(() => {
    const node = ref.current;
    if (!enabled || visible || !supportsObserver() || node === null) {
      return noop;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: scrollMargin, scrollMargin },
    );
    observer.observe(node);
    return (): void => {
      observer.disconnect();
    };
  }, [enabled, visible]);
  return [ref, visible];
}

/** Starts one abortable archive image load, updating `onState` and returning a cleanup revoker. */
function startImageFetch(
  loadImage: LoadImageFn,
  path: string,
  onState: (next: BlobState) => void,
): () => void {
  const controller = new AbortController();
  let objectUrl: string | null = null;
  const run = async (): Promise<void> => {
    try {
      const blob = await fetchSafeImageBlob(loadImage, path, controller.signal);
      if (!controller.signal.aborted) {
        if (blob === undefined) {
          onState({ status: "error" });
        } else {
          objectUrl = URL.createObjectURL(blob);
          onState({ status: "ready", url: objectUrl });
        }
      }
    } catch {
      if (!controller.signal.aborted) {
        onState({ status: "error" });
      }
    }
  };
  run().catch(noop);
  return (): void => {
    controller.abort();
    if (objectUrl !== null) {
      URL.revokeObjectURL(objectUrl);
    }
  };
}

/** Loads an archive image via `loadImage` once `visible` is true, revoking its object URL on cleanup. */
function useArchiveImage(
  path: string | undefined,
  loadImage: LoadImageFn | undefined,
  visible: boolean,
): BlobState {
  const [state, setState] = useState<BlobState>({ status: "idle" });
  useEffect(
    () =>
      path === undefined || loadImage === undefined || !visible
        ? noop
        : startImageFetch(loadImage, path, setState),
    [loadImage, path, visible],
  );
  return state;
}

export { useArchiveImage, useNearViewport };
export type { BlobState, LoadImageFn };
