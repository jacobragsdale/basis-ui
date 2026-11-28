/* Typography: shadcn ships it as a docs page of classes to copy (its typography examples), which `shadcn/no-restyle`
 * would make every app restyle text by hand to use. Here each style is a component under shadcn's example names, so
 * text looks the same in every app. Each renders through Base UI's `useRender`, so `render` changes its element and
 * keeps its look, as `<TypographyH2 render={<h3 />}>` for a heading that sits lower in the page's outline.
 *
 * The sizes are a step or two below shadcn's, which suit a docs site, to fit the firm's dense dashboards: the page
 * title is `text-2xl`, and body text `text-sm`, as in a Card. They carry no margins either, unlike shadcn's prose
 * rhythm (`mt-6` between paragraphs), because a dashboard spaces its parts with a parent's `gap`; an app places them
 * with `className`, as it places any component.
 *
 * Headings take the theme's display face, `font-display`, at its heading weight, `font-(--font-weight-heading)`, written so because `cn` would read a
 * `font-heading` as a second face and drop the first: the sans in most
 * themes, a face of its own in a theme whose headings have one. `TypographyDisplay` is a title above the scale's
 * headings, for a page that opens with its subject, and `TypographyEyebrow` the small label over a title. */

import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cn } from "cn";
import type { ReactElement } from "react";

/** A page's title, in an `<h1>`.
 *
 * @use For a page's title. The text below it takes its look from TypographyH2 to TypographyH4, TypographyP and the
 * rest, never from classes on a plain element; a number in it, from Num.
 * @see Num, DateTime
 *
 * @example
 * ```tsx
 * import { TypographyH1, TypographyMuted, TypographyP } from "@basis/ui";
 *
 * <>
 *   <TypographyH1>Rates book</TypographyH1>
 *   <TypographyP>Positions as of yesterday's close.</TypographyP>
 *   <TypographyMuted>Prices from the 16:00 snapshot.</TypographyMuted>
 * </>;
 * ```
 */
function TypographyH1({
  className,
  render,
  ...props
}: useRender.ComponentProps<"h1">): ReactElement {
  return useRender({
    defaultTagName: "h1",
    props: mergeProps<"h1">(
      {
        className: cn(
          "scroll-m-20 font-display text-2xl font-(--font-weight-heading) tracking-tight text-balance",
          className,
        ),
      },
      props,
    ),
    render,
    state: { slot: "typography-h1" },
  });
}

/** A section's title, in an `<h2>`, ruled off beneath. */
function TypographyH2({
  className,
  render,
  ...props
}: useRender.ComponentProps<"h2">): ReactElement {
  return useRender({
    defaultTagName: "h2",
    props: mergeProps<"h2">(
      {
        className: cn(
          "scroll-m-20 border-b pb-2 font-display text-xl font-(--font-weight-heading) tracking-tight",
          className,
        ),
      },
      props,
    ),
    render,
    state: { slot: "typography-h2" },
  });
}

/** A third-level heading, in the theme's type scale. */
function TypographyH3({
  className,
  render,
  ...props
}: useRender.ComponentProps<"h3">): ReactElement {
  return useRender({
    defaultTagName: "h3",
    props: mergeProps<"h3">(
      {
        className: cn(
          "scroll-m-20 font-display text-lg font-(--font-weight-heading) tracking-tight",
          className,
        ),
      },
      props,
    ),
    render,
    state: { slot: "typography-h3" },
  });
}

/** A fourth-level heading, in the theme's type scale. */
function TypographyH4({
  className,
  render,
  ...props
}: useRender.ComponentProps<"h4">): ReactElement {
  return useRender({
    defaultTagName: "h4",
    props: mergeProps<"h4">(
      {
        className: cn(
          "scroll-m-20 font-display text-base font-(--font-weight-heading) tracking-tight",
          className,
        ),
      },
      props,
    ),
    render,
    state: { slot: "typography-h4" },
  });
}

/** A display title, larger than any heading, in an `<h1>`: the name a page opens with, over its picture or its
 * story, from `text-4xl` on a phone to `text-6xl` on a wide screen. A page has one, in place of TypographyH1. */
function TypographyDisplay({
  className,
  render,
  ...props
}: useRender.ComponentProps<"h1">): ReactElement {
  return useRender({
    defaultTagName: "h1",
    props: mergeProps<"h1">(
      {
        className: cn(
          "scroll-m-20 font-display text-4xl font-(--font-weight-heading) tracking-tight text-balance md:text-5xl xl:text-6xl",
          className,
        ),
      },
      props,
    ),
    render,
    state: { slot: "typography-display" },
  });
}

/** A short label over a title, such as its section, its dates or its kind, in small capitals' manner: small, spaced
 * and muted, in a `<p>`. */
function TypographyEyebrow({
  className,
  render,
  ...props
}: useRender.ComponentProps<"p">): ReactElement {
  return useRender({
    defaultTagName: "p",
    props: mergeProps<"p">(
      {
        className: cn(
          "text-xs font-medium tracking-widest text-muted-foreground uppercase",
          className,
        ),
      },
      props,
    ),
    render,
    state: { slot: "typography-eyebrow" },
  });
}

/** Body text, in a `<p>`. */
function TypographyP({ className, render, ...props }: useRender.ComponentProps<"p">): ReactElement {
  return useRender({
    defaultTagName: "p",
    props: mergeProps<"p">({ className: cn("text-sm leading-6", className) }, props),
    render,
    state: { slot: "typography-p" },
  });
}

/** A larger, muted paragraph that introduces a page, under its title. */
function TypographyLead({
  className,
  render,
  ...props
}: useRender.ComponentProps<"p">): ReactElement {
  return useRender({
    defaultTagName: "p",
    props: mergeProps<"p">({ className: cn("text-base text-muted-foreground", className) }, props),
    render,
    state: { slot: "typography-lead" },
  });
}

/** Secondary text, such as a note under a figure or when its data was last current. */
function TypographyMuted({
  className,
  render,
  ...props
}: useRender.ComponentProps<"p">): ReactElement {
  return useRender({
    defaultTagName: "p",
    props: mergeProps<"p">({ className: cn("text-sm text-muted-foreground", className) }, props),
    render,
    state: { slot: "typography-muted" },
  });
}

/** Code within a sentence, such as an identifier or a command, in a `<code>`. */
function TypographyInlineCode({
  className,
  render,
  ...props
}: useRender.ComponentProps<"code">): ReactElement {
  return useRender({
    defaultTagName: "code",
    props: mergeProps<"code">(
      {
        className: cn(
          "relative rounded-sm bg-muted px-1 py-0.5 font-mono text-xs font-semibold",
          className,
        ),
      },
      props,
    ),
    render,
    state: { slot: "typography-inline-code" },
  });
}

/** A bulleted list, in a `<ul>` of `<li>` items. */
function TypographyList({
  className,
  render,
  ...props
}: useRender.ComponentProps<"ul">): ReactElement {
  return useRender({
    defaultTagName: "ul",
    props: mergeProps<"ul">(
      { className: cn("ml-6 list-disc text-sm leading-6 [&>li]:mt-1", className) },
      props,
    ),
    render,
    state: { slot: "typography-list" },
  });
}

export {
  TypographyDisplay,
  TypographyEyebrow,
  TypographyH1,
  TypographyH2,
  TypographyH3,
  TypographyH4,
  TypographyInlineCode,
  TypographyLead,
  TypographyList,
  TypographyMuted,
  TypographyP,
};
