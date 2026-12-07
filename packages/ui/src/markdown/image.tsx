/* Safe, viewport-gated image renderer for Markdown: blocks external images by default (showing a link instead of a
 * tracking pixel), loads authenticated archive images via useArchiveImage, and opens natural-size previews in a plain
 * Dialog (never inside an anchor, never offering open-in-new-tab). */

import { useState } from "react";
import type { ReactElement } from "react";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "#components/dialog.tsx";
import { ExternalLinkIcon } from "#vendor/lucide/external-link.tsx";
import { ImageIcon } from "#vendor/lucide/image.tsx";

import { useArchiveImage, useNearViewport } from "./image-load.ts";
import type { LoadImageFn } from "./image-load.ts";
import { classifyImage } from "./urls.ts";

interface MarkdownImageProps {
  readonly src: string;
  readonly alt: string;
  readonly title?: string | undefined;
  readonly basePath?: string | undefined;
  readonly externalImages: "allow" | "block";
  readonly insideLink: boolean;
  readonly loadImage?: LoadImageFn | undefined;
}

/** Broken or unavailable image fallback showing the image's alt text cleanly. */
function ImageFallback({ alt }: { readonly alt: string }): ReactElement {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md border border-edge bg-muted px-2.5 py-1.5 text-xs text-muted-foreground">
      <ImageIcon aria-hidden="true" className="size-3.5 shrink-0" />
      <span>{alt === "" ? "Image unavailable" : alt}</span>
    </span>
  );
}

/** Plain natural-size image preview dialog (no gallery behaviour, no open-in-new-tab). */
function ImagePreviewDialog({
  open,
  onOpenChange,
  src,
  alt,
  label,
}: {
  readonly open: boolean;
  readonly onOpenChange: (next: boolean) => void;
  readonly src: string;
  readonly alt: string;
  readonly label: string;
}): ReactElement {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-5xl">
        <DialogHeader>
          <DialogTitle>{label}</DialogTitle>
        </DialogHeader>
        <figure
          aria-label={label}
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- scrollable image preview region.
          tabIndex={0}
          className="m-0 max-h-screen overflow-auto focus-visible:outline-solid focus-visible:outline focus-visible:outline-offset-(--focus-offset) focus-visible:outline-ring"
        >
          <img src={src} alt={alt} className="h-auto max-w-none" />
        </figure>
      </DialogContent>
    </Dialog>
  );
}

/** Natural-aspect image element that records its intrinsic dimensions once loaded. */
function SizedImg({
  src,
  alt,
  title,
  onBroken,
}: {
  readonly src: string;
  readonly alt: string;
  readonly title?: string | undefined;
  readonly onBroken: () => void;
}): ReactElement {
  const [size, setSize] = useState<
    { readonly height: number; readonly width: number } | undefined
  >();
  return (
    <img
      src={src}
      alt={alt}
      title={title}
      width={size?.width}
      height={size?.height}
      loading="lazy"
      decoding="async"
      onLoad={(event) => {
        const { naturalHeight, naturalWidth } = event.currentTarget;
        if (naturalWidth > 0 && naturalHeight > 0) {
          setSize({ height: naturalHeight, width: naturalWidth });
        }
      }}
      onError={onBroken}
      className="h-auto max-w-full rounded-md border border-edge"
    />
  );
}

/** Renders a loaded image, optionally wrapped in a button opening a natural-size Dialog preview. */
function LoadedImage({
  src,
  alt,
  title,
  insideLink,
}: {
  readonly src: string;
  readonly alt: string;
  readonly title?: string | undefined;
  readonly insideLink: boolean;
}): ReactElement {
  const [broken, setBroken] = useState(false);
  const [open, setOpen] = useState(false);
  if (broken) {
    return <ImageFallback alt={alt} />;
  }
  const label = alt === "" ? (title ?? "Image") : alt;
  const img = (
    <SizedImg
      src={src}
      alt={alt}
      title={title}
      onBroken={() => {
        setBroken(true);
      }}
    />
  );
  if (insideLink) {
    return img;
  }
  return (
    <>
      <button
        type="button"
        aria-label={`Expand image: ${label}`}
        onClick={() => {
          setOpen(true);
        }}
        className="inline-block max-w-full cursor-pointer rounded-md p-0 text-left focus-visible:outline-solid focus-visible:outline focus-visible:outline-offset-(--focus-offset) focus-visible:outline-ring"
      >
        {img}
      </button>
      <ImagePreviewDialog open={open} onOpenChange={setOpen} src={src} alt={alt} label={label} />
    </>
  );
}

/** Link shown when an external image is blocked by policy. */
function BlockedExternalImage({
  href,
  alt,
}: {
  readonly href: string;
  readonly alt: string;
}): ReactElement {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex items-center gap-1 text-primary underline underline-offset-3"
    >
      <span>{alt === "" ? href : alt}</span>
      <ExternalLinkIcon aria-hidden="true" className="size-3 shrink-0" />
    </a>
  );
}

/** Renders an archive image target from its BlobState. */
function ArchiveImageView({
  blobState,
  alt,
  title,
  insideLink,
  anchorRef,
}: {
  readonly blobState: { readonly status: string; readonly url?: string };
  readonly alt: string;
  readonly title?: string | undefined;
  readonly insideLink: boolean;
  readonly anchorRef: React.RefObject<HTMLSpanElement | null>;
}): ReactElement {
  if (blobState.status === "ready" && blobState.url !== undefined) {
    return <LoadedImage src={blobState.url} alt={alt} title={title} insideLink={insideLink} />;
  }
  if (blobState.status === "error") {
    return <ImageFallback alt={alt} />;
  }
  return (
    <span ref={anchorRef} className="inline-block w-full max-w-md align-top">
      <span
        aria-hidden="true"
        data-slot="skeleton"
        className="block h-40 w-full animate-pulse rounded-md bg-muted"
      />
    </span>
  );
}

/** Renders an archive-relative image using viewport observation and Blob fetching. */
function ArchiveImage({
  path,
  alt,
  title,
  insideLink,
  loadImage,
}: {
  readonly path: string;
  readonly alt: string;
  readonly title?: string | undefined;
  readonly insideLink: boolean;
  readonly loadImage: LoadImageFn;
}): ReactElement {
  const [anchorRef, visible] = useNearViewport(true);
  const blobState = useArchiveImage(path, loadImage, visible);
  return (
    <ArchiveImageView
      blobState={blobState}
      alt={alt}
      title={title}
      insideLink={insideLink}
      anchorRef={anchorRef}
    />
  );
}

/** Renders a Markdown image according to URL policy, viewport-gated Blob loading, and accessible preview rules. */
function MarkdownImage(props: MarkdownImageProps): ReactElement {
  const { alt, basePath, externalImages, insideLink, loadImage, src, title } = props;
  const target = classifyImage(src, { basePath, externalImages });
  if (target.kind === "blocked-external") {
    return <BlockedExternalImage href={target.href} alt={alt} />;
  }
  if (target.kind === "data" || target.kind === "external") {
    return <LoadedImage src={target.src} alt={alt} title={title} insideLink={insideLink} />;
  }
  if (target.kind === "archive" && loadImage !== undefined) {
    return (
      <ArchiveImage
        path={target.path}
        alt={alt}
        title={title}
        insideLink={insideLink}
        loadImage={loadImage}
      />
    );
  }
  return <ImageFallback alt={alt} />;
}

export { MarkdownImage };
export type { LoadImageFn } from "./image-load.ts";
export type { MarkdownImageProps };
