/* The toast manager, as shadcn's Toast for Base UI makes it: Base UI's `createToastManager()`, made once, so that a
 * toast can be raised from anywhere, inside React or out, such as in a query's error handler. `<Toaster />` subscribes
 * to it and draws its toasts. Error and destructive toasts persist (`timeout: 0`) unless a caller explicitly sets
 * `timeout`, so errors never vanish unread. */

import { Toast as ToastPrimitive } from "@base-ui/react/toast";

/** The app's toast manager: `toast.add({ title, description, type })` raises a toast from anywhere, inside React or
 * out. Error and destructive toasts persist (`timeout: 0`) unless a caller explicitly sets `timeout`. */
const toast = ToastPrimitive.createToastManager();
const baseAdd = toast.add.bind(toast);

toast.add = (options): string => {
  const isError = options.type === "error" || options.type === "destructive";
  return baseAdd(
    isError && options.timeout === undefined
      ? { ...options, priority: options.priority ?? "high", timeout: 0 }
      : options,
  );
};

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

/** Raises a toast with an Undo action for reversible changes, committing `onCommit` after `undoDelayMs` unless the
 * user clicks Undo first. Returns the toast id. */
function toastUndo({
  title,
  description,
  undoDelayMs = defaultUndoMs,
  onCommit,
  onUndo,
}: ToastUndoOptions): string {
  let settled = false;
  let id = "";
  const timer = setTimeout(() => {
    if (!settled) {
      settled = true;
      Promise.resolve(onCommit()).catch(reportError);
    }
  }, undoDelayMs);
  id = toast.add({
    actionProps: {
      children: "Undo",
      onClick: () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          toast.close(id);
          onUndo();
        }
      },
    },
    description,
    onClose: () => {
      if (!settled) {
        settled = true;
        clearTimeout(timer);
        Promise.resolve(onCommit()).catch(reportError);
      }
    },
    timeout: undoDelayMs,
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
