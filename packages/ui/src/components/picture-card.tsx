/* PictureCard: a picture edge to edge with its caption, the whole card one link. Not in shadcn, whose Card frames its
 * content with padding that would frame a picture too; written for basis-ui's picture-led apps. The picture's box keeps
 * one proportion for every card of a grid, so the grid's rows line up, and the picture fills it by `fit`: `cover` for
 * a picture near the box's shape, cropped about its focal `position`, and `contain` for one much taller or wider, such
 * as a standing figure or a scroll, shown whole on the card's surface. */

import { useRender } from "@base-ui/react/use-render";
import { cn } from "cn";
import type { ReactElement, ReactNode } from "react";

import { Picture } from "./picture.tsx";
import type { PictureProps } from "./picture.tsx";
import { pictureCardVariants } from "./picture-card-variants.ts";

/** The picture a card shows: Picture's props, without the box's own. */
type PictureCardPicture = Pick<
  PictureProps,
  "alt" | "fit" | "height" | "lowSrc" | "placeholder" | "position" | "src" | "width"
>;

/** A card's title's heading level. */
type PictureCardLevel = "h2" | "h3" | "h4";

interface PictureCardProps extends Omit<useRender.ComponentProps<"a">, "children" | "title"> {
  /** The picture, edge to edge across the card's top, or across the whole card with `caption="over"`. */
  readonly picture: PictureCardPicture;
  /** The card's title, in the display face. */
  readonly title: ReactNode;
  /** A line under the title, such as dates or a maker, muted. */
  readonly meta?: ReactNode;
  /** A sentence or two under the meta, such as a summary; left out of an `over` caption. */
  readonly children?: ReactNode;
  /** The picture's box, as CSS's `aspect-ratio`, the same for every card of a grid so its rows line up.
   * @default "4 / 3" */
  readonly ratio?: string;
  /** Where the caption sits: `under` the picture, on the card, or `over` the picture's foot.
   * @default "under" */
  readonly caption?: "under" | "over";
  /** The title's heading: `h3` under a section's heading, `h2` under the page's own title.
   * @default "h3" */
  readonly level?: PictureCardLevel;
}

/** A card's title; a little smaller on a phone, where cards stand two to a row, so a name such as "Vincent van Gogh"
 * takes two lines rather than three. */
const titleClass =
  "font-display text-base leading-tight font-(--font-weight-heading) tracking-tight text-balance md:text-lg";

function CardTitle({
  level,
  title,
}: {
  readonly level: PictureCardLevel;
  readonly title: ReactNode;
}): ReactElement {
  if (level === "h2") {
    return <h2 className={titleClass}>{title}</h2>;
  }
  if (level === "h3") {
    return <h3 className={titleClass}>{title}</h3>;
  }
  return <h4 className={titleClass}>{title}</h4>;
}

type CardBodyProps = Required<Pick<PictureCardProps, "caption" | "level" | "ratio">> &
  Pick<PictureCardProps, "children" | "meta" | "picture" | "title">;

/** The card's picture and its caption, under or over it. */
function CardBody({
  caption,
  children,
  level,
  meta,
  picture,
  ratio,
  title,
}: CardBodyProps): ReactElement {
  const words = (
    <>
      <CardTitle level={level} title={title} />
      {meta === undefined ? null : <span className="text-sm text-muted-foreground">{meta}</span>}
    </>
  );
  return (
    <>
      <div
        className={cn(
          "relative aspect-(--card-ratio) shrink-0 overflow-hidden",
          caption === "over" && "grow",
        )}
        style={{ "--card-ratio": ratio }}
      >
        <div className="size-full transition-transform duration-panel group-hover/picture-card:scale-105">
          <Picture {...picture} fill />
        </div>
      </div>
      {caption === "over" ? (
        <div className="absolute inset-x-0 bottom-0 flex flex-col gap-0.5 bg-overlay px-3 py-2.5 md:px-4 md:py-3">
          {words}
        </div>
      ) : (
        <div className="flex flex-col gap-0.5 px-3 pt-2.5 pb-3 md:gap-1 md:p-4">
          {words}
          {children === undefined ? null : <p className="text-sm leading-relaxed">{children}</p>}
        </div>
      )}
    </>
  );
}

/** A card that is a picture with its title, its meta and a line about it, the whole card one link through `render`.
 *
 * @use For a grid of things each shown by a picture: a collection's sections, a catalogue's items, people with their
 * portraits. Give it the router's link through `render`. For pictures of mixed proportions shown as they are, use
 * PictureWall; for a card of data with no picture, Card.
 * @see Picture, PictureWall, Card, Item
 *
 * @example
 * ```tsx
 * import { PictureCard } from "@basis/ui";
 *
 * <PictureCard
 *   href="/sections/harbours"
 *   picture={{
 *     alt: "Harbour at dawn, A. Painter, 1890",
 *     height: 1200,
 *     placeholder: "#6b5a3c",
 *     src: "/media/thumb/harbour.webp",
 *     width: 1600,
 *   }}
 *   title="Harbours"
 *   meta="1850–1910 · Northern coasts"
 * >
 *   Painters who set up their easels on the quay.
 * </PictureCard>;
 * ```
 */
function PictureCard({
  caption = "under",
  children,
  className,
  level = "h3",
  meta,
  picture,
  ratio = "4 / 3",
  render,
  title,
  ...props
}: PictureCardProps): ReactElement {
  const body = { caption, children, level, meta, picture, ratio, title };
  return useRender({
    defaultTagName: "a",
    props: {
      ...props,
      children: <CardBody {...body} />,
      className: cn(pictureCardVariants({ caption }), className),
    },
    render,
    state: { slot: "picture-card" },
  });
}

export { PictureCard };
export type { PictureCardLevel, PictureCardPicture, PictureCardProps };
