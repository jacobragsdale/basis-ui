/* Lightbox: one picture as large as the window allows, on the page's own background, edge to edge. Not in shadcn;
 * written for basis-ui's picture-led apps on Base UI's Dialog, which traps the focus inside it, closes on Escape and
 * returns the focus where it was. A side panel holds the caller's content, such as the picture's title and story; on
 * a narrow screen it becomes a sheet under the picture, the two scrolling together. Previous and next sit over the
 * picture's edges and answer the arrow keys. On a touch screen a swipe across the picture steps instead, the picture
 * following the finger, and a swipe down from the top closes it, as a phone's photo apps do; the buttons over the
 * edges, which would cover the picture there, are left out. On a phone it keeps clear of the notch and the home
 * indicator. The lightbox is controlled: an app that gives the picture an address opens it from the address and
 * closes it with Back, so a link to it opens it and Back closes it. */

import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { useRef, useState } from "react";
import type { KeyboardEvent, ReactElement, ReactNode, RefObject } from "react";

import { ChevronLeftIcon } from "#vendor/lucide/chevron-left.tsx";
import { ChevronRightIcon } from "#vendor/lucide/chevron-right.tsx";
import { XIcon } from "#vendor/lucide/x.tsx";

import { Button } from "./button.tsx";
import { Picture } from "./picture.tsx";
import type { PictureProps } from "./picture.tsx";
import { useSwipe } from "./use-swipe.ts";

/** The picture a lightbox shows: Picture's props, without the box's own. */
type LightboxPicture = Pick<
  PictureProps,
  "alt" | "enlarge" | "height" | "lowSrc" | "placeholder" | "src" | "width"
>;

/** The controls over the picture's edges: what each does, and its name for a screen reader. */
interface LightboxSteps {
  /** Goes to the picture before this one, from the button over the picture's left edge and the left arrow key; none
   * is shown when unset. */
  readonly onPrevious?: (() => void) | undefined;
  /** Goes to the picture after this one, from the button over the right edge and the right arrow key. */
  readonly onNext?: (() => void) | undefined;
  /** The previous button's name for a screen reader.
   * @default "Previous picture" */
  readonly previousLabel?: string;
  /** The next button's name for a screen reader.
   * @default "Next picture" */
  readonly nextLabel?: string;
}

interface LightboxProps extends LightboxSteps {
  /** Whether the lightbox is open. */
  readonly open: boolean;
  /** Called with `false` when the user closes it, with Escape or its close button; the app closes it, as by going
   * back to the address that opened it. */
  readonly onOpenChange: (open: boolean) => void;
  /** The picture, shown whole, as large as the window allows. */
  readonly picture: LightboxPicture;
  /** The lightbox's name for a screen reader, such as the picture's title. The side panel shows its own heading. */
  readonly title: string;
  /** The side panel: the picture's title, its facts and its story, which the caller writes. */
  readonly children?: ReactNode;
}

/** Whether a key press belongs to a field, where the arrow keys move the caret rather than the picture. */
function inField(target: EventTarget): boolean {
  return (
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    (target instanceof HTMLElement && target.isContentEditable)
  );
}

interface StageProps extends Required<Pick<LightboxSteps, "nextLabel" | "previousLabel">> {
  readonly onPrevious: (() => void) | undefined;
  readonly onNext: (() => void) | undefined;
  readonly picture: LightboxPicture;
  /** Takes the stage's element as it is drawn: for the focus as the lightbox opens, and for the swipes. */
  readonly stage: (element: HTMLDivElement | null) => void;
}

/** The picture, contained in what the window leaves it, with previous and next over its edges. It takes the focus as
 * the lightbox opens, so the arrow keys work at once and no control shows a focus ring unasked. */
function Stage({
  nextLabel,
  onNext,
  onPrevious,
  picture,
  previousLabel,
  stage,
}: StageProps): ReactElement {
  return (
    <div
      className="relative h-(--lightbox-stage) shrink-0 p-2 outline-none sm:p-4 lg:h-auto lg:min-h-0 lg:min-w-0 lg:flex-1 lg:shrink"
      data-slot="lightbox-stage"
      ref={stage}
      style={{ "--lightbox-stage": "68svh" }}
      tabIndex={-1}
    >
      <Picture {...picture} fill fit="contain" loading="eager" />
      {onPrevious === undefined ? null : (
        <span className="absolute top-1/2 left-3 -translate-y-1/2 pointer-coarse:hidden">
          <Button aria-label={previousLabel} onClick={onPrevious} size="icon-lg" variant="overlay">
            <ChevronLeftIcon />
          </Button>
        </span>
      )}
      {onNext === undefined ? null : (
        <span className="absolute top-1/2 right-3 -translate-y-1/2 pointer-coarse:hidden">
          <Button aria-label={nextLabel} onClick={onNext} size="icon-lg" variant="overlay">
            <ChevronRightIcon />
          </Button>
        </span>
      )}
    </div>
  );
}

/** The close button, in the window's corner over the picture or the panel, where it stays as a phone scrolls, below
 * the notch. */
function CloseButton(): ReactElement {
  return (
    <span className="fixed top-safe-3 right-3 z-raised">
      <DialogPrimitive.Close render={<Button size="icon-lg" variant="overlay" />}>
        <XIcon />
        <span className="sr-only">Close</span>
      </DialogPrimitive.Close>
    </span>
  );
}

/** The swipes on the stage: across it to step, down from the popup's top to close. Returns the stage's callback ref,
 * the stage's element for the focus as the lightbox opens, and the popup's callback ref. */
function useLightboxSwipe({
  onNext,
  onOpenChange,
  onPrevious,
  showing,
}: Pick<LightboxProps, "onNext" | "onOpenChange" | "onPrevious"> & { readonly showing: string }): {
  readonly focused: RefObject<HTMLDivElement | null>;
  readonly setPopup: (element: HTMLDivElement | null) => void;
  readonly stage: (element: HTMLDivElement | null) => void;
} {
  const focused = useRef<HTMLDivElement>(null);
  const [stageElement, setStageElement] = useState<HTMLDivElement | null>(null);
  const [popup, setPopup] = useState<HTMLDivElement | null>(null);
  const close = (): void => {
    onOpenChange(false);
  };
  useSwipe(
    stageElement,
    { down: close, left: onNext, right: onPrevious },
    { scroller: popup, showing },
  );
  const stage = (element: HTMLDivElement | null): void => {
    focused.current = element;
    setStageElement(element);
  };
  return { focused, setPopup, stage };
}

/** The arrow keys' steps: left to the picture before, right to the next, but in a field, where they move the caret. */
function stepKeys(
  onPrevious: (() => void) | undefined,
  onNext: (() => void) | undefined,
): (event: KeyboardEvent) => void {
  return (event) => {
    const steps: Readonly<Record<string, (() => void) | undefined>> = {
      ArrowLeft: onPrevious,
      ArrowRight: onNext,
    };
    const step = steps[event.key];
    if (step !== undefined && !inField(event.target)) {
      event.preventDefault();
      step();
    }
  };
}

/** A full-window viewer of one picture, on the page's background, with a side panel for its story and previous and
 * next over its edges.
 *
 * @use For a picture opened large from a wall or a card, with what the app knows of it beside it. Give it an address
 * of its own in the app, so a link opens it and Back closes it. For a short task over the page, use Dialog; for
 * details beside the page with no picture, Sheet.
 * @see Picture, PictureWall, Dialog, Sheet, Toggle
 *
 * @example
 * ```tsx
 * import { Lightbox, TypographyH2, TypographyP } from "@basis/ui";
 *
 * <Lightbox
 *   open
 *   onOpenChange={() => undefined}
 *   title="Harbour at dawn"
 *   picture={{
 *     alt: "Harbour at dawn, A. Painter, 1890",
 *     height: 1200,
 *     lowSrc: "/media/thumb/harbour.webp",
 *     src: "/media/full/harbour.webp",
 *     width: 1600,
 *   }}
 *   onNext={() => undefined}
 *   onPrevious={() => undefined}
 * >
 *   <TypographyH2>Harbour at dawn</TypographyH2>
 *   <TypographyP>The first light on the masts, painted from the quay.</TypographyP>
 * </Lightbox>;
 * ```
 */
function Lightbox({
  children,
  nextLabel = "Next picture",
  onNext,
  onOpenChange,
  onPrevious,
  open,
  picture,
  previousLabel = "Previous picture",
  title,
}: LightboxProps): ReactElement {
  const { focused, setPopup, stage } = useLightboxSwipe({
    onNext,
    onOpenChange,
    onPrevious,
    showing: picture.src,
  });
  const onKeyDown = stepKeys(onPrevious, onNext);
  return (
    <DialogPrimitive.Root data-slot="lightbox" onOpenChange={onOpenChange} open={open}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Backdrop className="fixed inset-0 isolate z-popup bg-background" />
        <DialogPrimitive.Popup
          data-slot="lightbox-content"
          className="fixed inset-0 z-popup flex flex-col overflow-y-auto overscroll-contain bg-background pt-safe pb-safe text-foreground outline-none transition-opacity duration-popup data-ending-style:opacity-0 data-starting-style:opacity-0 lg:flex-row lg:overflow-hidden"
          initialFocus={focused}
          onKeyDown={onKeyDown}
          ref={setPopup}
        >
          <DialogPrimitive.Title className="sr-only">{title}</DialogPrimitive.Title>
          <Stage {...{ nextLabel, onNext, onPrevious, picture, previousLabel, stage }} />
          <aside
            aria-label={title}
            className="flex w-full shrink-0 flex-col gap-5 border-t border-border px-5 pt-5 pb-10 lg:w-96 lg:overflow-y-auto lg:border-t-0 lg:border-l lg:pt-16 xl:w-md"
            data-slot="lightbox-panel"
            style={{ "--gutter": "calc(var(--spacing) * 5)" }}
          >
            {children}
          </aside>
          <CloseButton />
        </DialogPrimitive.Popup>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export { Lightbox };
export type { LightboxPicture, LightboxProps, LightboxSteps };
