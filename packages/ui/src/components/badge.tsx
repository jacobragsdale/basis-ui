/* Badge, from shadcn's Base UI source: a short label for a status or a count, rendered by Base UI's `useRender` so
 * `render` can make it a link. `dot` puts a small circle in the badge's text colour before its label, so a status
 * reads by a shape as well as a colour. */

import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cn } from "cn";
import type { ReactElement } from "react";

import type { VariantProps } from "#vendor/cva/cva.ts";

import { badgeVariants } from "./badge-variants.ts";

/** A badge: a `<span>`, or the element `render` names, with `data-slot="badge"` and its variant as `data-variant`.
 * `dot` puts a small circle in its status colour before the label.
 *
 * @use For a short status or count beside text, such as a trade's state in a table. For something the user turns on,
 * use Toggle; for a message, Alert.
 * @see Table, Item, Alert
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
