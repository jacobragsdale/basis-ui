/* Badge, from shadcn's Base UI source: a short label for a status or a count, rendered by Base UI's `useRender` so
 * `render` can make it a link. `dot` puts a small circle in the badge's text colour before its label, so a status
 * reads by a shape as well as a colour. */

import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cn } from "cn";
import type { ReactElement } from "react";

import type { VariantProps } from "#vendor/cva/cva.ts";

import { cva } from "#vendor/cva/cva.ts";

/** Badge's look. `neutral` is a status with nothing to say, and the other status variants sit on their status's `-subtle` tint, with the status colour as text, a pair the
 * theme holds to 5.5:1; show the status with an icon, a dot or a word as well as the colour. Its height is its text's
 * line and its one-pixel border either side, the same in both densities, where a fixed `h-5` took 15 px in the compact one and
 * clipped the text's descenders. A badge is no control, so it holds no 24 px target. */
const badgeVariants = cva(
  "group/badge inline-flex h-auto w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-pill border border-transparent px-2 py-0 text-xs font-medium whitespace-nowrap transition-colors focus-visible:border-ring focus-visible:outline-solid focus-visible:outline focus-visible:outline-offset-(--focus-offset) focus-visible:outline-ring has-data-[icon=inline-end]:pr-(--control-xs-inset-icon) has-data-[icon=inline-start]:pl-(--control-xs-inset-icon) aria-invalid:border-destructive aria-invalid:outline-destructive [&>svg]:pointer-events-none [&>svg]:size-(--control-xs-icon)!",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground [a]:hover:bg-primary-hover [a]:active:bg-primary-active",
        neutral:
          "bg-secondary text-secondary-foreground [a]:hover:bg-secondary-hover [a]:active:bg-secondary-active",
        outline: "border-border text-foreground [a]:hover:bg-muted [a]:hover:text-muted-foreground",
        ghost: "hover:bg-muted hover:text-muted-foreground",
        link: "text-primary underline-offset-4 hover:underline",
        success:
          "bg-success-subtle text-success [a]:hover:bg-success-subtle-hover [a]:active:bg-success-subtle",
        warning:
          "bg-warning-subtle text-warning [a]:hover:bg-warning-subtle-hover [a]:active:bg-warning-subtle",
        info: "bg-info-subtle text-info [a]:hover:bg-info-subtle-hover [a]:active:bg-info-subtle",
        destructive:
          "bg-destructive-subtle text-destructive focus-visible:outline-destructive [a]:hover:bg-destructive-subtle-hover [a]:active:bg-destructive-subtle",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);
/** A badge: a `<span>`, or the element `render` names, with `data-slot="badge"` and its variant as `data-variant`.
 * `dot` puts a small circle in its status colour before the label.
 *
 * @use For a short status or count beside text, such as a trade's state in a table. For something the user turns on,
 * use Toggle; for a message, Alert.
 * @see StatusDot, Table, Alert
 *
 * @example
 * ```tsx
 * import { Badge } from "@basis/ui";
 *
 * <Badge variant="success" dot>
 *   Settled
 * </Badge>;
 * ```
 */
function Badge({
  className,
  variant = "default",
  dot = false,
  render,
  ...props
}: useRender.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & {
    /** Puts a small circle in the badge's text colour before its label, a shape beside the colour for a status. The
     * label is the badge's children, also with `render`. */
    readonly dot?: boolean | undefined;
  }): ReactElement {
  const classes = cn(badgeVariants({ variant }), className);
  // The dot goes before the badge's own children; without it, the children, or those of the element `render` names,
  // stay as they are.
  const own = dot
    ? {
        children: (
          <>
            <span
              aria-hidden="true"
              data-slot="badge-dot"
              className="size-2 shrink-0 rounded-full bg-current"
            />
            {props.children}
          </>
        ),
      }
    : {};
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">({ className: classes }, props, own),
    render,
    state: { slot: "badge", variant },
  });
}

export { Badge };
