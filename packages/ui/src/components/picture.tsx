/* Picture: an image that holds its place before it arrives. Not in shadcn, whose apps show data rather than pictures;
 * written for basis-ui's picture-led apps. Its box takes the picture's proportions from its width and height, or the
 * box its parent gives it, so nothing on the page moves as it loads. The placeholder colour shows first, then a
 * low-resolution source the browser may already hold, such as a wall's thumbnail, then the full picture fades in over
 * them. The fade is the theme's panel duration, which reduced motion stops. */

import { cn } from "cn";
import { useState } from "react";
import type { ComponentProps, ReactElement } from "react";

/** Where a picture that is cropped to its box keeps its subject: a CSS position, such as `center`, `top` or `50% 30%`. */
type FocalPosition = string;

interface PictureProps extends Omit<ComponentProps<"span">, "children"> {
  /** The picture's address. */
  readonly src: string;
  /** What the picture shows, for a screen reader and when it cannot load: its title, maker and date, or `""` for a
   * picture that only decorates. */
  readonly alt: string;
  /** The picture's width in pixels, or any number in proportion with its height, so its box is laid out before it
   * arrives. */
  readonly width: number;
  /** The picture's height in pixels, or any number in proportion with its width. */
  readonly height: number;
  /** A colour the box shows until the picture arrives, as CSS, such as the picture's own average colour; the muted
   * surface unless set. */
  readonly placeholder?: string | undefined;
  /** A smaller source shown until the picture has arrived, such as the thumbnail a wall already loaded. */
  readonly lowSrc?: string | undefined;
  /** How the picture fills a box of other proportions: `cover` crops it to fill the box, `contain` shows it whole
   * inside the box. Its own box, without `fill`, has its proportions, where the two are alike.
   * @default "cover" */
  readonly fit?: "cover" | "contain";
  /** Where a cropped picture keeps its subject, as CSS's `object-position`: `center`, `top`, `50% 20%`.
   * @default "center" */
  readonly position?: FocalPosition | undefined;
  /** Whether the picture fills the box its parent gives it, rather than taking its own proportions at the parent's
   * width. */
  readonly fill?: boolean;
  /** Whether the browser waits until the picture nears the screen to load it: `lazy` for a picture down a page,
   * `eager` for one in view as the page opens.
   * @default "lazy" */
  readonly loading?: "eager" | "lazy";
}

/** The width over the height, as CSS's `aspect-ratio`, square for a picture whose size is missing. */
function ratioOf(width: number, height: number): string {
  return width > 0 && height > 0 ? `${String(width)} / ${String(height)}` : "1 / 1";
}

type ImagesProps = Pick<
  PictureProps,
  "alt" | "fit" | "height" | "loading" | "lowSrc" | "src" | "width"
>;

/** The low-resolution source, when given, and the full picture over it, faded in once it has arrived. */
function Images({ alt, fit, height, loading, lowSrc, src, width }: ImagesProps): ReactElement {
  const [arrived, setArrived] = useState<string | null>(null);
  const imageClass = cn(
    "absolute inset-0 size-full object-(--picture-position)",
    fit === "contain" ? "object-contain" : "object-cover",
  );
  return (
    <>
      {lowSrc === undefined ? null : (
        <img
          alt=""
          aria-hidden="true"
          className={imageClass}
          decoding="async"
          loading={loading}
          src={lowSrc}
        />
      )}
      <img
        alt={alt}
        className={cn(
          imageClass,
          "opacity-0 transition-opacity duration-panel",
          arrived === src && "opacity-100",
        )}
        decoding="async"
        height={height}
        key={src}
        loading={loading}
        onLoad={() => {
          setArrived(src);
        }}
        ref={(image) => {
          if (image?.complete === true && image.naturalWidth > 0) {
            setArrived(src);
          }
        }}
        src={src}
        width={width}
      />
    </>
  );
}

/** A picture in a box that holds its proportions before it arrives, over its placeholder colour, the full picture
 * fading in over a low-resolution one when given.
 *
 * @use For any image that is content: a work, a product, a photograph, a cover. Give its width and height so the page
 * does not move as it loads. A person's small round picture is an Avatar; a wall of many pictures is PictureWall, and
 * one opened large is Lightbox.
 * @see PictureCard, PictureWall, Lightbox, AspectRatio, Avatar
 *
 * @example
 * ```tsx
 * import { Picture } from "@basis/ui";
 *
 * <Picture
 *   src="/media/full/harbour-at-dawn.webp"
 *   lowSrc="/media/thumb/harbour-at-dawn.webp"
 *   alt="Harbour at dawn, A. Painter, 1890"
 *   width={1600}
 *   height={1200}
 *   placeholder="#6b5a3c"
 * />;
 * ```
 */
function Picture({
  alt,
  className,
  fill = false,
  fit = "cover",
  height,
  loading = "lazy",
  lowSrc,
  placeholder,
  position,
  src,
  style,
  width,
  ...props
}: PictureProps): ReactElement {
  return (
    <span
      data-slot="picture"
      data-fit={fit}
      className={cn(
        "relative block overflow-hidden",
        fill ? "size-full" : "aspect-(--picture-ratio) w-full",
        fit === "cover" && "bg-(--picture-colour)",
        className,
      )}
      style={{
        ...style,
        "--picture-colour": placeholder ?? "var(--muted)",
        "--picture-position": position ?? "center",
        "--picture-ratio": ratioOf(width, height),
      }}
      {...props}
    >
      <Images
        alt={alt}
        fit={fit}
        height={height}
        loading={loading}
        lowSrc={lowSrc}
        src={src}
        width={width}
      />
    </span>
  );
}

export { Picture };
export type { FocalPosition, PictureProps };
