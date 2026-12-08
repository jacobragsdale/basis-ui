/* TextLink: a link in text, such as a CUSIP in a table's cell or a bond named in a sentence, in the theme's look for
 * one: the primary colour, underlined, with the focus outline every control has. The router's `Link` renders an `<a>`
 * with no look, so an agent gave it `text-primary underline` by hand, a look of its own; the lint refuses colour and
 * decoration classes on it and names this component. It renders through Base UI's `useRender`, so `render` makes it
 * the router's link, which renders the `<a>` and types `to` and `params`, as ButtonLink does; `className` only places
 * it. */

import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cn } from "cn";
import type { ReactElement } from "react";

type TextLinkProps = useRender.ComponentProps<"a"> & {
  /** `default` is primary and underlined; `quiet` is foreground ink that underlines in `primary-rule` on hover. */
  readonly variant?: "default" | "quiet" | undefined;
  /** Stretches the link's hit area across its nearest positioned ancestor, such as a Card. */
  readonly cover?: boolean | undefined;
};

/** A link in text, in the theme's look for one: an `<a>`, or the element `render` names, such as the router's Link.
 *
 * @use For a link within text or in a table's cell: to a page of the app as `<TextLink render={<Link
 * to="/bonds/$security" params={{ security }} />}>`, or elsewhere by `href`. For a link that looks like a button, use
 * ButtonLink; for the app's navigation, the shell's sidebar.
 * @see ButtonLink, Breadcrumb
 *
 * @example
 * ```tsx
 * import { TextLink } from "@basis/ui";
 * import { Link } from "@tanstack/react-router";
 *
 * <TextLink render={<Link to="/bonds/$security" params={{ security: "US91282CRF04" }} />}>
 *   US91282CRF04
 * </TextLink>;
 * ```
 */
function TextLink({
  className,
  cover = false,
  render,
  variant = "default",
  ...props
}: TextLinkProps): ReactElement {
  return useRender({
    defaultTagName: "a",
    props: mergeProps<"a">(
      {
        className: cn(
          "rounded-sm font-medium underline-offset-4 outline-none focus-visible:outline-solid focus-visible:outline focus-visible:outline-offset-(--focus-offset) focus-visible:outline-ring",
          variant === "quiet"
            ? "text-foreground no-underline decoration-primary-rule hover:underline"
            : "text-primary underline",
          cover && "after:absolute after:inset-0",
          className,
        ),
      },
      props,
    ),
    render,
    state: { slot: "text-link" },
  });
}

export { TextLink };
export type { TextLinkProps };
