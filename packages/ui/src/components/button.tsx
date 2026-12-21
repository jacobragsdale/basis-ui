/* Button, from shadcn's Base UI source: Base UI's button, styled by `buttonVariants`. An app chooses its look through
 * `variant` and `size`, and `className` only places it, which `shadcn/no-restyle` enforces. */

import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cn } from "cn";
import type { ReactElement } from "react";

import type { VariantProps } from "#vendor/cva/cva.ts";

import { buttonVariants } from "./button-variants.ts";
import { Spinner } from "./spinner.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip.tsx";

interface ButtonProps extends ButtonPrimitive.Props, VariantProps<typeof buttonVariants> {
  /** Shows a leading spinner, marks the button `aria-busy` and disables clicks while an async action runs. */
  readonly pending?: boolean | undefined;
  /** Explains why a disabled button is unavailable, in a tooltip on hover and focus, keeping it focusable. */
  readonly disabledReason?: string | undefined;
}

/** A button. `render` swaps its element but keeps a button's role, so a link that should look like a button is a
 * `ButtonLink` instead.
 *
 * @use For an action on the page, such as submitting a form or opening a dialog. For a link to another page, use
 * ButtonLink; for something the user turns on and off, Toggle.
 * @see ButtonLink, ButtonGroup, Toggle, Spinner, Tooltip
 *
 * @example
 * ```tsx
 * import { Button } from "@basis/ui";
 *
 * <Button variant="outline" size="sm" onClick={() => undefined}>
 *   Export
 * </Button>;
 * ```
 */
function Button({
  className,
  variant = "default",
  size = "default",
  pending = false,
  disabledReason,
  disabled,
  focusableWhenDisabled,
  children,
  ...props
}: ButtonProps): ReactElement {
  const isDisabled = disabled === true || pending;
  const explain = isDisabled && disabledReason !== undefined && disabledReason !== "";
  const button = (
    <ButtonPrimitive
      data-slot="button"
      disabled={isDisabled}
      focusableWhenDisabled={explain ? true : focusableWhenDisabled}
      aria-busy={pending || undefined}
      className={cn(
        buttonVariants({ size, variant }),
        explain && "aria-disabled:pointer-events-auto",
        className,
      )}
      {...props}
    >
      {pending ? <Spinner data-icon="inline-start" /> : null}
      {children}
    </ButtonPrimitive>
  );
  if (!explain) {
    return button;
  }
  return (
    <Tooltip>
      <TooltipTrigger render={button} />
      <TooltipContent>{disabledReason}</TooltipContent>
    </Tooltip>
  );
}

export { Button };
export type { ButtonProps };
