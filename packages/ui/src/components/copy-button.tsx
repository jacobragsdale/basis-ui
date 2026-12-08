/* CopyButton: an icon button that copies a value, such as a CUSIP, an ISIN or a trade's id, to the clipboard. For about
 * a second after a copy its icon is a check in the success colour, swapped at once with no motion, and a polite live
 * region beside it says "Copied" to a screen reader. A copy the browser refuses raises an error toast, as DataTable's
 * copy does.
 *
 * It takes Button's `variant` and `size`, through Button's classes imported as `copyButtonVariants`, so `@shadcn/lint`
 * and `shadcn/no-restyle` list Button's variants and sizes for it, as they do for ButtonLink. */

import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cn } from "cn";
import { useEffect, useRef, useState } from "react";
import type { ReactElement } from "react";

import type { VariantProps } from "#vendor/cva/cva.ts";
import { CheckIcon } from "#vendor/lucide/check.tsx";
import { CopyIcon } from "#vendor/lucide/copy.tsx";

import { buttonVariants as copyButtonVariants } from "./button-variants.ts";
import { toast } from "./toast-manager.ts";

/** How long the check shows after a copy, in milliseconds. */
const copiedFor = 1000;

interface CopyButtonProps
  extends
    Omit<ButtonPrimitive.Props, "children" | "value" | "aria-label" | "onCopy">,
    VariantProps<typeof copyButtonVariants> {
  /** The text it copies, such as a CUSIP. */
  readonly value: string;
  /** Its name, which a screen reader reads, such as "Copy CUSIP". When `text` is set, the label must contain it. */
  readonly label: string;
  /** Words shown beside the icon, such as "Copy Markdown"; icon-only otherwise. */
  readonly text?: string | undefined;
  /** Called with the value once it is on the clipboard. */
  readonly onCopied?: ((value: string) => void) | undefined;
}

/** Says the copy failed, with the browser's reason. */
function showFailure(error: unknown): void {
  toast.add({
    description:
      error instanceof Error
        ? error.message
        : "The browser did not allow the page to use the clipboard.",
    title: "Not copied",
    type: "destructive",
  });
}

/** Writes `value` to the clipboard, or fails with a plain message where the page has no clipboard API. */
async function writeClipboard(value: string): Promise<void> {
  const clipboard = globalThis.navigator?.clipboard;
  if (clipboard === undefined) {
    throw new Error("Clipboard access requires a secure (HTTPS or localhost) page.");
  }
  await clipboard.writeText(value);
}

/** Whether a copy was made in the last second, and the copy itself, which puts `value` on the clipboard. */
function useCopied(
  value: string,
  onCopied: ((value: string) => void) | undefined,
): readonly [boolean, () => void] {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(
    () => (): void => {
      clearTimeout(timer.current);
    },
    [],
  );
  const write = async (): Promise<void> => {
    await writeClipboard(value);
    clearTimeout(timer.current);
    setCopied(true);
    timer.current = setTimeout(() => {
      setCopied(false);
    }, copiedFor);
    onCopied?.(value);
  };
  const copy = (): void => {
    write().catch(showFailure);
  };
  return [copied, copy];
}

/** Visible button words stacked in one grid cell so the button keeps its width when swapping to "Copied". */
function CopyButtonText({
  copied,
  text,
}: {
  readonly copied: boolean;
  readonly text: string;
}): ReactElement {
  return (
    <span aria-hidden="true" className="grid">
      <span className={cn("col-start-1 row-start-1", copied && "invisible")}>{text}</span>
      <span className={cn("col-start-1 row-start-1", !copied && "invisible")}>Copied</span>
    </span>
  );
}

/** An icon or labelled button that copies `value` to the clipboard, its icon a check for a second after.
 *
 * @use For an identifier the user pastes elsewhere, such as a CUSIP, an ISIN or a trade's id, beside it in a table, a
 * DescriptionList or a detail's header. For a table's selected rows, DataTable's own copy; for an action with a word,
 * Button.
 * @see Button, DescriptionList, DataTable, Tooltip
 *
 * @example
 * ```tsx
 * import { CopyButton } from "@basis/ui";
 *
 * <p className="flex items-center gap-1">
 *   912828XG0
 *   <CopyButton value="912828XG0" label="Copy CUSIP" />
 * </p>;
 * ```
 */
function CopyButton({
  value,
  label,
  text,
  onCopied,
  variant = "ghost",
  size,
  className,
  onClick,
  ...props
}: CopyButtonProps): ReactElement {
  const [copied, copy] = useCopied(value, onCopied);
  const resolvedSize = size ?? (text === undefined ? "icon-xs" : "sm");
  const iconAttr = text === undefined ? undefined : "inline-start";
  return (
    <>
      <ButtonPrimitive
        data-slot="copy-button"
        data-copied={copied ? "" : undefined}
        aria-label={label}
        className={cn(
          copyButtonVariants({ size: resolvedSize, variant }),
          "data-copied:[&_svg]:text-success",
          className,
        )}
        onClick={(event) => {
          onClick?.(event);
          if (!event.defaultPrevented) {
            copy();
          }
        }}
        {...props}
      >
        {copied ? (
          <CheckIcon aria-hidden="true" data-icon={iconAttr} />
        ) : (
          <CopyIcon aria-hidden="true" data-icon={iconAttr} />
        )}
        {text === undefined ? null : <CopyButtonText copied={copied} text={text} />}
      </ButtonPrimitive>
      <output aria-live="polite" className="sr-only">
        {copied ? "Copied" : ""}
      </output>
    </>
  );
}

export { CopyButton };
export type { CopyButtonProps };
