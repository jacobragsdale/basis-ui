/* PictureWall: pictures in justified rows, each at its true proportions, laid out from their sizes before any arrives.
 * Not in shadcn; written for basis-ui's picture-led apps. Only the rows near the screen are drawn: the rest of the wall
 * is empty space of the right height, so a wall of thousands scrolls as lightly as one of twenty and the scrollbar is
 * right from the start. The rows go in blocks, each drawn once an IntersectionObserver finds it within two screens of
 * view, so the next tile always exists before the keyboard's focus reaches it. */

import { useRender } from "@base-ui/react/use-render";
import { cn } from "cn";
import { useRef } from "react";
import type { ReactElement, ReactNode } from "react";

import { Picture } from "./picture.tsx";
import { useNearScreen, useWidth } from "./picture-wall-hooks.ts";
import { blocksOf, layoutWall } from "./picture-wall-layout.ts";
import type { WallBlock } from "./picture-wall-layout.ts";

/** A picture on a wall. */
interface PictureWallItem {
  /** What tells it from the wall's other pictures. */
  readonly id: string;
  /** The picture's address: a small one, such as a 480-pixel thumbnail, since a wall shows many. */
  readonly src: string;
  /** What it shows, for a screen reader: its title, maker and date. */
  readonly alt: string;
  /** Its width in pixels, or any number in proportion with its height. */
  readonly width: number;
  /** Its height in pixels, or any number in proportion with its width. */
  readonly height: number;
  /** The colour its place shows until it arrives, as CSS. */
  readonly placeholder?: string | undefined;
  /** Whether it may be drawn larger than `width` and `height`, which are then its real size: a small picture shows at
   * its own size on its colour rather than stretched into a blur. */
  readonly enlarge?: boolean | undefined;
}

type PictureWallSize = "sm" | "md" | "lg";

/** The height a row aims for, in pixels, on a wide wall and on a narrow one. */
const rowHeights: Readonly<
  Record<PictureWallSize, { readonly wide: number; readonly narrow: number }>
> = {
  lg: { narrow: 220, wide: 340 },
  md: { narrow: 160, wide: 250 },
  sm: { narrow: 110, wide: 170 },
};
/** A wall narrower than this, a phone's, takes the narrow rows and gap. */
const narrowBelow = 640;
const wideGap = 12;
const narrowGap = 6;
/** Rows drawn or left out together. */
const rowsPerBlock = 4;
/** The blocks drawn before the observer has first said where the screen is: those within this many pixels of the
 * wall's top. Pictures within half of it load at once, as the page opens. */
const firstDrawn = 2400;

interface TileOptions<Item extends PictureWallItem> {
  /** The element a picture renders as, such as the router's link to it, `<Link to="/works/$id" params={...} />`;
   * a button that calls `onOpen` unless set. */
  readonly renderItem?: ((item: Item, index: number) => ReactElement) | undefined;
  /** What choosing a picture does, when `renderItem` gives no link of its own: open it in a Lightbox. */
  readonly onOpen?: ((item: Item, index: number) => void) | undefined;
  /** What shows over the picture's foot while the pointer rests on it or it has focus, such as its title and maker. It
   * is drawn for the eye: the picture's `alt` names it for a screen reader. */
  readonly renderCaption?: ((item: Item) => ReactNode) | undefined;
  /** A control in the picture's corner, such as a favourite's toggle, on `variant="overlay"`: shown while the pointer
   * rests on the picture or the focus is within it, and always while `actionShownFor` says so. */
  readonly renderAction?: ((item: Item) => ReactNode) | undefined;
  /** Whether the picture's action shows even at rest, as a favourite's does once it is chosen. */
  readonly actionShownFor?: ((item: Item) => boolean) | undefined;
}

interface TileProps<Item extends PictureWallItem> extends TileOptions<Item> {
  readonly item: Item;
  readonly index: number;
  readonly eager: boolean;
}

/** The picture as a link or a button, with its caption over its foot. */
function Opener<Item extends PictureWallItem>({
  renderCaption,
  eager,
  index,
  item,
  renderItem,
  onOpen,
}: Omit<TileProps<Item>, "actionShownFor" | "renderAction">): ReactElement {
  const opens =
    renderItem === undefined
      ? {
          onClick: (): void => {
            onOpen?.(item, index);
          },
          type: "button" as const,
        }
      : {};
  const picture = {
    alt: item.alt,
    enlarge: item.enlarge ?? true,
    height: item.height,
    placeholder: item.placeholder,
    src: item.src,
    width: item.width,
  };
  return useRender({
    defaultTagName: "button",
    props: {
      ...opens,
      children: (
        <>
          <Picture {...picture} fill loading={eager ? "eager" : "lazy"} />
          {renderCaption === undefined ? null : (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col gap-0.5 bg-overlay px-3 py-2 text-left text-foreground opacity-0 transition-opacity duration-popup group-focus-within/tile:opacity-100 group-hover/tile:opacity-100"
            >
              {renderCaption(item)}
            </span>
          )}
        </>
      ),
      className:
        "block size-full cursor-pointer overflow-hidden rounded-sm outline-none focus-visible:outline-solid focus-visible:outline focus-visible:outline-offset-(--focus-offset) focus-visible:outline-ring",
    },
    render: renderItem?.(item, index),
  });
}

function Tile<Item extends PictureWallItem>({
  renderAction,
  actionShownFor,
  ...props
}: TileProps<Item>): ReactElement {
  return (
    <div data-slot="picture-wall-tile" className="group/tile relative size-full">
      <Opener {...props} />
      {renderAction === undefined ? null : (
        <span
          className={cn(
            "absolute top-2 right-2 opacity-0 transition-opacity duration-popup group-focus-within/tile:opacity-100 group-hover/tile:opacity-100",
            actionShownFor?.(props.item) === true && "opacity-100",
          )}
        >
          {renderAction(props.item)}
        </span>
      )}
    </div>
  );
}

interface BlockProps<Item extends PictureWallItem> extends TileOptions<Item> {
  readonly block: WallBlock;
  readonly items: readonly Item[];
}

function Block<Item extends PictureWallItem>({
  block,
  items,
  ...options
}: BlockProps<Item>): ReactElement {
  const [observe, near] = useNearScreen(block.top < firstDrawn);
  const tiles = near ? block.rows.flatMap((row) => row.tiles.map((tile) => ({ row, tile }))) : [];
  return (
    <div
      className="absolute inset-x-0 top-(--block-top) h-(--block-height)"
      ref={observe}
      style={{
        "--block-height": `${String(block.height)}px`,
        "--block-top": `${String(block.top)}px`,
      }}
    >
      {tiles.map(({ row, tile }) => {
        const item = items[tile.index];
        return item === undefined ? null : (
          <div
            className="absolute top-(--tile-y) left-(--tile-x) h-(--tile-h) w-(--tile-w)"
            key={tile.id}
            style={{
              "--tile-h": `${String(row.height)}px`,
              "--tile-w": `${String(tile.width)}px`,
              "--tile-x": `${String(tile.left)}px`,
              "--tile-y": `${String(row.top - block.top)}px`,
            }}
          >
            <Tile eager={row.top < firstDrawn / 2} index={tile.index} item={item} {...options} />
          </div>
        );
      })}
    </div>
  );
}

interface PictureWallProps<Item extends PictureWallItem> extends TileOptions<Item> {
  /** The pictures, in the wall's order. */
  readonly items: readonly Item[];
  /** What the wall holds, for a screen reader, such as "Works by A. Painter". */
  readonly label: string;
  /** How tall its rows run: `lg` for a few pictures to dwell on, `sm` for many to scan.
   * @default "md" */
  readonly size?: PictureWallSize;
  /** Classes that place the wall: margin, width, and flex or grid placement. */
  readonly className?: string;
}

/** A wall of pictures in justified rows, each at its true proportions, drawn only near the screen.
 *
 * @use For many pictures to browse, of mixed proportions: a collection, search results, a person's favourites. Each
 * opens through `renderItem`, a link of its own, or `onOpen`, such as into a Lightbox. For pictures of one shape in a
 * grid with text under each, use PictureCard in a grid.
 * @see Picture, PictureCard, Lightbox, Toggle
 *
 * @example
 * ```tsx
 * import { PictureWall } from "@basis/ui";
 *
 * const items = [
 *   { alt: "Harbour at dawn, A. Painter, 1890", height: 1200, id: "harbour", src: "/media/thumb/harbour.webp", width: 1600 },
 *   { alt: "Portrait of a woman, A. Painter, 1894", height: 2000, id: "portrait", src: "/media/thumb/portrait.webp", width: 1400 },
 * ];
 *
 * <PictureWall
 *   items={items}
 *   label="Works by A. Painter"
 *   renderCaption={(item) => item.alt}
 *   onOpen={(item) => {
 *     location.hash = item.id;
 *   }}
 * />;
 * ```
 */
function PictureWall<Item extends PictureWallItem>({
  className,
  items,
  label,
  size = "md",
  ...options
}: PictureWallProps<Item>): ReactElement {
  const ref = useRef<HTMLElement>(null);
  const width = useWidth(ref);
  const narrow = width < narrowBelow;
  const gap = narrow ? narrowGap : wideGap;
  const heights = rowHeights[size];
  const layout = layoutWall(items, {
    gap,
    rowHeight: narrow ? heights.narrow : heights.wide,
    width,
  });
  return (
    <section
      aria-label={label}
      data-slot="picture-wall"
      className={cn("relative h-(--wall-height) w-full", className)}
      ref={ref}
      style={{ "--wall-height": `${String(layout.height)}px` }}
    >
      {blocksOf(layout, rowsPerBlock).map((block) => (
        <Block block={block} items={items} key={block.top} {...options} />
      ))}
    </section>
  );
}

export { PictureWall };
export type { PictureWallItem, PictureWallProps, PictureWallSize };
