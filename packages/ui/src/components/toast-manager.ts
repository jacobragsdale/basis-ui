/* The toast manager, as shadcn's Toast for Base UI makes it: Base UI's `createToastManager()`, made once, so that a
 * toast can be raised from anywhere, inside React or out, such as in a query's error handler. `<Toaster />` subscribes
 * to it and draws its toasts. Error and destructive toasts, a rejected `toast.promise`'s among them, persist
 * (`timeout: 0`) unless a caller explicitly sets `timeout`, so errors never vanish unread. */

import { Toast as ToastPrimitive } from "@base-ui/react/toast";

/** The app's toast manager: `toast.add({ title, description, type })` raises a toast from anywhere, inside React or
 * out. Error and destructive toasts persist (`timeout: 0`) unless a caller explicitly sets `timeout`, whether `add`
 * raises them, `update` turns them into one or `promise` rejects. */
const toast = ToastPrimitive.createToastManager<object>();
const baseAdd = toast.add.bind(toast);
const baseUpdate = toast.update.bind(toast);
const basePromise = toast.promise.bind(toast);

function isErrorType(type: string | undefined): boolean {
  return type === "error" || type === "destructive";
}

toast.add = (options): string =>
  baseAdd(
    isErrorType(options.type) && options.timeout === undefined
      ? { ...options, priority: options.priority ?? "high", timeout: 0 }
      : options,
  );

toast.update = <T extends object>(
  id: string,
  updates: Parameters<typeof baseUpdate<T>>[1],
): void => {
  baseUpdate<T>(id, (previous) => {
    const next = typeof updates === "function" ? updates(previous) : updates;
    if (next.type === undefined || next.timeout !== undefined) {
      return next;
    }
    if (isErrorType(next.type)) {
      return { ...next, timeout: 0 };
    }
    // An error that a retry mended closes as any other toast does.
    return isErrorType(previous.type) ? { ...next, timeout: undefined } : next;
  });
};

toast.promise = async (promise, options) =>
  basePromise(promise, {
    ...options,
    error: (error: unknown) => {
      const given = typeof options.error === "function" ? options.error(error) : options.error;
      const shown = typeof given === "string" ? { description: given } : given;
      return { ...shown, timeout: shown.timeout ?? 0 };
    },
  });

/** Options for `toastUndo`, which delays committing a reversible action while offering an inline Undo button. */
interface ToastUndoOptions {
  /** Short statement of what happened, such as "Deleted view Rates". */
  readonly title: string;
  /** Optional detail shown beneath the title. */
  readonly description?: string | undefined;
  /** How long to wait before committing in milliseconds; 5,000 by default. */
  readonly undoDelayMs?: number | undefined;
  /** Runs once the undo window expires without the user undoing. */
  readonly onCommit: () => void | Promise<void>;
  /** Runs if the user clicks Undo before the timer fires. */
  readonly onUndo: () => void;
}

const defaultUndoMs = 5000;

/** Raises a toast with an Undo action for reversible changes, committing `onCommit` after `undoDelayMs`, or as soon as
 * the user closes the toast, unless the user clicks Undo first. The toast closes as it commits, so Undo always works
 * while it shows. Returns the toast id. */
function toastUndo({
  title,
  description,
  undoDelayMs = defaultUndoMs,
  onCommit,
  onUndo,
}: ToastUndoOptions): string {
  let settled = false;
  let id = "";
  const settle = (act: () => void): void => {
    if (!settled) {
      settled = true;
      clearTimeout(timer);
      toast.close(id);
      act();
    }
  };
  const commit = (): void => {
    Promise.resolve(onCommit()).catch(reportError);
  };
  const timer = setTimeout(() => {
    settle(commit);
  }, undoDelayMs);
  id = toast.add({
    actionProps: {
      children: "Undo",
      onClick: () => {
        settle(onUndo);
      },
    },
    description,
    onClose: () => {
      settle(commit);
    },
    // The timer above closes it: Base UI's own waits while the pointer rests on the toast.
    timeout: 0,
    title,
    type: "info",
  });
  return id;
}

/** Base UI's own: `createToastManager()` makes a manager apart from the app's, for a `<Toaster toastManager={...}>` of
 * its own, as in a test, and `useToastManager()` reads the toasts and the same methods inside a provider. */
const { createToastManager, useToastManager } = ToastPrimitive;

export { createToastManager, toast, toastUndo, useToastManager };
export type { ToastUndoOptions };
