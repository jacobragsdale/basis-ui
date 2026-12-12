/* useFormDraft: checkpoints dirty form values to sessionStorage so a Citrix disconnect or accidental reload never
 * wipes a half-entered trade ticket or settlement form. */

import { useEffect, useRef, useState } from "react";
import { z } from "zod";
import type { ZodType } from "zod";

/** Stored draft envelope in sessionStorage. */
interface StoredDraft<TValues> {
  readonly savedAt: number;
  readonly values: TValues;
}

const storedDraftSchema = z.object({
  savedAt: z.number(),
  values: z.unknown(),
});

/** Options for `useFormDraft`. */
interface FormDraftOptions<TValues> {
  /** Unique sessionStorage key for this form, such as `"book-trade.draft"`. */
  readonly key: string;
  /** Current form values to persist while dirty. */
  readonly values: TValues;
  /** Whether the form has unsaved user edits worth checkpointing. */
  readonly dirty: boolean;
  /** Validates and parses restored values from storage; invalid drafts are ignored. */
  readonly parse: ZodType<TValues> | ((raw: unknown) => TValues | undefined);
  /** Debounce delay in milliseconds before writing to sessionStorage; 500 by default. */
  readonly debounceMs?: number | undefined;
}

/** What `useFormDraft` returns for offering a one-click restore or discard banner. */
interface FormDraftState<TValues> {
  /** Whether a valid saved draft is available to restore. */
  readonly hasDraft: boolean;
  /** Epoch milliseconds when the saved draft was written, or `null` when none exists. */
  readonly savedAt: number | null;
  /** Returns the saved values and closes the prompt. Keep the checkpoint until discard or successful submission. */
  readonly restore: () => TValues | undefined;
  /** Removes the stored draft from sessionStorage and clears the prompt. */
  readonly discard: () => void;
}

const defaultDebounceMs = 500;

function parseDraft<TValues>(
  raw: unknown,
  parse: FormDraftOptions<TValues>["parse"],
): StoredDraft<TValues> | null {
  const envelope = storedDraftSchema.safeParse(raw);
  if (!envelope.success) {
    return null;
  }
  const { savedAt, values } = envelope.data;
  const parsed = typeof parse === "function" ? parse(values) : parse.safeParse(values).data;
  return parsed === undefined ? null : { savedAt, values: parsed };
}

function readDraft<TValues>(
  key: string,
  parse: FormDraftOptions<TValues>["parse"],
): StoredDraft<TValues> | null {
  try {
    const raw = sessionStorage.getItem(key);
    if (raw === null) {
      return null;
    }
    return parseDraft(JSON.parse(raw), parse);
  } catch {
    return null;
  }
}

function removeDraft(key: string): void {
  try {
    sessionStorage.removeItem(key);
  } catch {
    // Storage unavailable (private mode or quota).
  }
}

interface Discarded {
  readonly key: string;
  readonly values: unknown;
}

function scheduleSave(
  { key, values }: Discarded,
  debounceMs: number,
  discarded: { current: Discarded | undefined },
): () => void {
  const timer = setTimeout(() => {
    try {
      const last = discarded.current;
      if (last?.key === key && JSON.stringify(last.values) === JSON.stringify(values)) {
        return;
      }
      discarded.current = undefined;
      sessionStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), values }));
    } catch {
      // Ignore storage quota errors so form editing never throws.
    }
  }, debounceMs);
  return (): void => {
    clearTimeout(timer);
  };
}

/** Checkpoints dirty form `values` to `sessionStorage` under `key` and exposes `restore` / `discard` if a valid draft
 * was left behind by a disconnect or reload. */
function useFormDraft<TValues>({
  key,
  values,
  dirty,
  parse,
  debounceMs = defaultDebounceMs,
}: FormDraftOptions<TValues>): FormDraftState<TValues> {
  const [held, setHeld] = useState(() => ({ draft: readDraft(key, parse), key }));
  // React retries this render before committing it, so callbacks never mix two tickets.
  if (held.key !== key) {
    setHeld({ draft: readDraft(key, parse), key });
  }
  const { draft } = held;
  const discarded = useRef<Discarded | undefined>(undefined);
  const pending = useRef<(() => void) | undefined>(undefined);
  useEffect(() => {
    if (!dirty || discarded.current?.key !== key) {
      discarded.current = undefined;
    }
    const cancel =
      dirty && draft === null ? scheduleSave({ key, values }, debounceMs, discarded) : undefined;
    pending.current = cancel;
    return cancel;
  }, [debounceMs, dirty, draft, key, values]);

  const discard = (): void => {
    discarded.current = { key, values };
    pending.current?.();
    removeDraft(key);
    if (draft !== null) {
      setHeld({ draft: null, key });
    }
  };

  const restore = (): TValues | undefined => {
    setHeld({ draft: null, key });
    return draft?.values;
  };

  return {
    discard,
    hasDraft: draft !== null,
    restore,
    savedAt: draft?.savedAt ?? null,
  };
}

export { useFormDraft };
export type { FormDraftOptions, FormDraftState };
