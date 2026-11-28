/* Swatch: a colour shown as itself, such as one of a picture's palette or a choice of colour. Not in shadcn; written
 * for basis-ui's picture-led apps. The colour is data, not a token, so the component sets it as a CSS variable, which
 * an app's code cannot do for a class of its own. */

import { useRender } from "@base-ui/react/use-render";
import { cn } from "cn";
import type { ReactElement } from "react";

import { swatchVariants } from "./swatch-variants.ts";

interface SwatchProps extends Omit<useRender.ComponentProps<"span">, "children" | "color"> {
  /** The colour, as CSS, such as `#6b5a3c` or `oklch(0.5 0.1 70)`. */
  readonly colour: string;
  /** Its name for a screen reader, such as "Raw umber, #5a4632", or what choosing it does when it is a link, such as
   * "Works in raw umber". */
  readonly label: string;
  /** How large it is drawn.
   * @default "md" */
  readonly size?: "sm" | "md" | "lg";
  /** A round chip, or a bar that fills its width.
   * @default "round" */
  readonly shape?: "round" | "bar";
}

/** A colour, drawn as itself in a chip or a bar, named for a screen reader; a link or a button through `render`.
 *
 * @use For a colour that is content: one of a picture's palette, a product's colours, a choice of colour to search by.
 * A status takes its colour from a Badge's variant instead, and a chart's series from the chart.
 * @see Picture, Badge, Button
 *
 * @example
 * ```tsx
 * import { Swatch } from "@basis/ui";
 *
 * <div className="flex gap-2">
 *   <Swatch colour="#5a4632" label="Raw umber" />
 *   <Swatch colour="#1f3f8f" label="Ultramarine" render={<a href="/colour/1f3f8f" />} />
 * </div>;
 * ```
 */
function Swatch({
  className,
  colour,
  label,
  render,
  shape,
  size,
  style,
  ...props
}: SwatchProps): ReactElement {
  return useRender({
    defaultTagName: "span",
    props: {
      ...(render === undefined ? { role: "img" } : {}),
      "aria-label": label,
      title: label,
      ...props,
      className: cn(swatchVariants({ shape, size }), className),
      style: { ...style, "--swatch-colour": colour },
    },
    render,
    state: { slot: "swatch" },
  });
}

export { Swatch };
export type { SwatchProps };
