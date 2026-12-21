/* The typed confirmation: an action that cannot be undone, such as deleting a book or closing a fund, asks for the
 * name of what it acts on to be typed before its button works, so a click alone cannot do it. */

import { useId, useState } from "react";
import type { ReactElement, ReactNode } from "react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "./alert-dialog.tsx";
import { ErrorAlert } from "./error-alert.tsx";
import { Input } from "./input.tsx";
import { Label } from "./label.tsx";
import { Spinner } from "./spinner.tsx";

interface TypedConfirmDialogProps {
  /** Whether the dialog is open; the page holds it, as the action's button opens it. */
  readonly open: boolean;
  /** Called to open or close it: Cancel, Escape and a confirmed action close it, though neither Cancel nor Escape
   * does while the action runs. */
  readonly onOpenChange: (open: boolean) => void;
  /** What is asked, such as "Delete the book Rates?". */
  readonly title: string;
  /** What the action does and what it cannot undo. */
  readonly description: ReactNode;
  /** Optional structured review summary shown above the typed input, such as a DescriptionList of trade terms. */
  readonly summary?: ReactNode;
  /** The text to type, such as the book's name; it must match exactly, case and all, its runs of spaces read as one,
   * as the label shows them. An empty text never matches, so the action stays off until there is a subject. */
  readonly confirmText: string;
  /** The button's words, such as "Delete book". */
  readonly actionLabel: string;
  /** The cancel button's words; "Cancel" unless set. */
  readonly cancelLabel?: string | undefined;
  /** The confirm button's look: `destructive` by default, or `default` for non-destructive high-stakes actions such as
   * booking a trade.
   * @default "destructive" */
  readonly variant?: "destructive" | "default" | undefined;
  /** Runs once the text matches and the button is pressed; async promises keep the dialog open with a spinner until
   * resolved, and show an ErrorAlert if rejected. */
  readonly onConfirm: () => void | Promise<void>;
}

/** Text with its runs of white space as one space and none at its ends, as the label shows it. */
function shownText(text: string): string {
  return text.trim().replaceAll(/\s+/gu, " ");
}

/** Whether what was typed matches the text to type, case and all, its spaces as the label shows them. An empty text
 * never matches, so a subject not yet chosen cannot be confirmed with nothing typed. */
function confirmTextMatches(typed: string, confirmText: string): boolean {
  const wanted = shownText(confirmText);
  return wanted !== "" && shownText(typed) === wanted;
}

interface ConfirmRun {
  readonly onConfirm: () => void | Promise<void>;
  readonly onOpenChange: (open: boolean) => void;
  readonly setPending: (value: boolean) => void;
  readonly setError: (value: unknown) => void;
}

/** Runs an async or sync `onConfirm`, tracking pending and error state cleanly. */
async function runConfirm({
  onConfirm,
  onOpenChange,
  setPending,
  setError,
}: ConfirmRun): Promise<void> {
  setPending(true);
  setError(null);
  try {
    await onConfirm();
    onOpenChange(false);
  } catch (error) {
    setError(error);
  } finally {
    setPending(false);
  }
}

function ConfirmInput({
  id,
  confirmText,
  typed,
  pending,
  onTyped,
}: {
  readonly id: string;
  readonly confirmText: string;
  readonly typed: string;
  readonly pending: boolean;
  readonly onTyped: (value: string) => void;
}): ReactElement {
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>
        Type <span className="font-semibold">{confirmText}</span> to confirm
      </Label>
      <Input
        id={id}
        value={typed}
        disabled={pending}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => {
          onTyped(event.currentTarget.value);
        }}
      />
    </div>
  );
}

type ConfirmBodyProps = Pick<
  TypedConfirmDialogProps,
  | "confirmText"
  | "actionLabel"
  | "cancelLabel"
  | "variant"
  | "summary"
  | "onConfirm"
  | "onOpenChange"
> & { readonly pending: boolean; readonly setPending: (value: boolean) => void };

/** The field that asks for the text, and the buttons, which start again each time the dialog opens. */
function ConfirmBody({
  confirmText,
  actionLabel,
  cancelLabel = "Cancel",
  variant = "destructive",
  summary,
  onConfirm,
  onOpenChange,
  pending,
  setPending,
}: ConfirmBodyProps): ReactElement {
  const [typed, setTyped] = useState("");
  const [error, setError] = useState<unknown>(null);
  const id = useId();
  const matches = confirmTextMatches(typed, confirmText);
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if (matches && !pending) {
          runConfirm({ onConfirm, onOpenChange, setError, setPending }).catch(reportError);
        }
      }}
    >
      {summary}
      <ConfirmInput
        id={id}
        confirmText={confirmText}
        typed={typed}
        pending={pending}
        onTyped={setTyped}
      />
      <ErrorAlert error={error} />
      <AlertDialogFooter>
        <AlertDialogCancel disabled={pending}>{cancelLabel}</AlertDialogCancel>
        <AlertDialogAction type="submit" variant={variant} disabled={!matches || pending}>
          {pending ? <Spinner data-icon="inline-start" /> : null}
          {actionLabel}
        </AlertDialogAction>
      </AlertDialogFooter>
    </form>
  );
}

/**
 * A dialog that asks for a name to be typed before an action that cannot be undone.
 *
 * @use For deleting or closing something with consequences, such as a book, a fund or a saved model. For an action a
 * click may confirm, use AlertDialog.
 * @see AlertDialog, UnsavedChangesGuard
 *
 * @example
 * ```tsx
 * import { Button, TypedConfirmDialog } from "@basis/ui";
 * import { useState } from "react";
 *
 * const [open, setOpen] = useState(false);
 *
 * <>
 *   <Button variant="destructive" onClick={() => { setOpen(true); }}>Delete book</Button>
 *   <TypedConfirmDialog
 *     open={open}
 *     onOpenChange={setOpen}
 *     title="Delete the book Rates?"
 *     description="Its positions move to Unassigned. This cannot be undone."
 *     confirmText="Rates"
 *     actionLabel="Delete book"
 *     onConfirm={() => undefined}
 *   />
 * </>;
 * ```
 */
function TypedConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  summary,
  confirmText,
  actionLabel,
  cancelLabel,
  variant,
  onConfirm,
}: TypedConfirmDialogProps): ReactElement {
  const [pending, setPending] = useState(false);
  return (
    <AlertDialog
      open={open}
      onOpenChange={(next) => {
        if (!pending) {
          onOpenChange(next);
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {open ? (
          <ConfirmBody
            confirmText={confirmText}
            actionLabel={actionLabel}
            cancelLabel={cancelLabel}
            variant={variant}
            summary={summary}
            onConfirm={onConfirm}
            onOpenChange={onOpenChange}
            pending={pending}
            setPending={setPending}
          />
        ) : null}
      </AlertDialogContent>
    </AlertDialog>
  );
}

export { TypedConfirmDialog };
export type { TypedConfirmDialogProps };
