import "#styles.css";

import { Lightbox, Picture, PictureCard, PictureWall, Swatch } from "@basis/ui";
import { describe, expect, test, vi } from "vite-plus/test";
import { render } from "vitest-browser-react";
import { userEvent } from "vite-plus/test/browser";

import { samples } from "./picture-samples.ts";

const [harbour, portrait] = samples;
if (harbour === undefined || portrait === undefined) {
  throw new Error("The gallery's samples hold a landscape and a portrait.");
}

describe("Picture", () => {
  test("its box takes the picture's proportions before the picture arrives, over its colour", async () => {
    const screen = await render(
      <div className="w-96">
        <Picture {...harbour} src="/never-arrives.webp" />
      </div>,
    );
    const box = screen.container.querySelector("[data-slot=picture]");
    if (box === null) {
      throw new Error("Picture draws its box.");
    }
    const { height, width } = box.getBoundingClientRect();
    expect(Math.round((width / height) * 100)).toBe(
      Math.round((harbour.width / harbour.height) * 100),
    );
    expect(getComputedStyle(box).backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
    await expect.element(screen.getByRole("img", { name: harbour.alt })).toBeInTheDocument();
  });

  test("the picture fades in once it has arrived", async () => {
    const screen = await render(
      <div className="w-96">
        <Picture {...portrait} />
      </div>,
    );
    const image = screen.getByRole("img", { name: portrait.alt });
    await expect.poll(() => getComputedStyle(image.element()).opacity).toBe("1");
  });
});

describe("Picture that may not enlarge", () => {
  test("is drawn at its real size, centred on its colour, in a box larger than it", async () => {
    const small = { ...harbour, height: 150, width: 200 };
    const screen = await render(
      <div className="size-96">
        <Picture {...small} enlarge={false} fill fit="contain" />
      </div>,
    );
    const image = screen.getByRole("img", { name: harbour.alt }).element();
    const { height, width } = image.getBoundingClientRect();
    expect([Math.round(width), Math.round(height)]).toStrictEqual([200, 150]);
  });
});

describe("PictureCard", () => {
  test("is one link, named by its title, with its heading", async () => {
    const screen = await render(
      <PictureCard href="#harbour" meta="1890" picture={harbour} title="Harbours">
        On the quay.
      </PictureCard>,
    );
    const link = screen.getByRole("link");
    await expect.element(link).toHaveAttribute("href", "#harbour");
    await expect.element(screen.getByRole("heading", { level: 3, name: "Harbours" })).toBeVisible();
  });
});

describe("PictureCard with its caption over the picture", () => {
  test("fills its place, though it holds nothing of its own width", async () => {
    const screen = await render(
      <div className="flex w-96">
        <PictureCard caption="over" href="#harbour" picture={harbour} title="Harbours" />
      </div>,
    );
    const { width } = screen.getByRole("link").element().getBoundingClientRect();
    expect(Math.round(width)).toBe(384);
  });
});

describe("PictureWall", () => {
  test("lays every picture out, each a button named by its picture, that opens it", async () => {
    const opened = vi.fn<(item: unknown, index: number) => void>();
    const screen = await render(
      <div className="w-4xl">
        <PictureWall items={samples} label="A wall" onOpen={opened} />
      </div>,
    );
    const wall = screen.getByRole("region", { name: "A wall" });
    await expect.element(wall).toBeVisible();
    expect(wall.getByRole("button").all()).toHaveLength(samples.length);
    await wall.getByRole("button", { name: portrait.alt }).click();
    expect(opened).toHaveBeenCalledWith(portrait, 1);
  });
});

describe("Swatch", () => {
  test("is an image of its colour, named by its label, or a link through render", async () => {
    const screen = await render(
      <>
        <Swatch colour="#1f3f8f" label="Ultramarine" />
        <Swatch
          colour="#c9a23f"
          label="Works in gold"
          render={<a aria-label="Works in gold" href="#gold" />}
        />
      </>,
    );
    const swatch = screen.getByRole("img", { name: "Ultramarine" });
    expect(getComputedStyle(swatch.element()).backgroundColor).toBe("rgb(31, 63, 143)");
    await expect.element(screen.getByRole("link", { name: "Works in gold" })).toBeVisible();
  });
});

/** A lightbox's stage, the picture's box, which takes the swipes. */
function stageOf(dialog: Element): HTMLElement {
  const stage = dialog.querySelector<HTMLElement>('[data-slot="lightbox-stage"]');
  if (stage === null) {
    throw new Error("the lightbox has no stage");
  }
  return stage;
}

/** A finger's swipe on an element, from one point to another, in a few moves. */
function swipe(
  element: HTMLElement,
  from: { readonly x: number; readonly y: number },
  to: { readonly x: number; readonly y: number },
): void {
  const touchAt = (x: number, y: number): Touch =>
    new Touch({ clientX: x, clientY: y, identifier: 1, target: element });
  const send = (type: string, touches: readonly Touch[], changed: readonly Touch[]): void => {
    element.dispatchEvent(
      new TouchEvent(type, {
        bubbles: true,
        cancelable: true,
        changedTouches: [...changed],
        touches: [...touches],
      }),
    );
  };
  send("touchstart", [touchAt(from.x, from.y)], [touchAt(from.x, from.y)]);
  const steps = 6;
  for (let step = 1; step <= steps; step += 1) {
    const at = touchAt(
      from.x + ((to.x - from.x) * step) / steps,
      from.y + ((to.y - from.y) * step) / steps,
    );
    send("touchmove", [at], [at]);
  }
  send("touchend", [], [touchAt(to.x, to.y)]);
}

describe("Lightbox", () => {
  test("shows the picture with its panel and steps with the arrow keys and its buttons", async () => {
    const previous = vi.fn<() => void>();
    const next = vi.fn<() => void>();
    const screen = await render(
      <Lightbox
        onNext={next}
        onOpenChange={vi.fn<(open: boolean) => void>()}
        onPrevious={previous}
        open
        picture={harbour}
        title="Harbour at dawn"
      >
        <p>The story of the picture.</p>
      </Lightbox>,
    );
    await expect.element(screen.getByRole("dialog", { name: "Harbour at dawn" })).toBeVisible();
    await expect.element(screen.getByText("The story of the picture.")).toBeVisible();
    await userEvent.keyboard("{ArrowRight}");
    await userEvent.keyboard("{ArrowLeft}");
    expect([next.mock.calls.length, previous.mock.calls.length]).toStrictEqual([1, 1]);
    await screen.getByRole("button", { name: "Next picture" }).click();
    expect(next).toHaveBeenCalledTimes(2);
  });

  test("closes on Escape", async () => {
    const changed = vi.fn<(open: boolean) => void>();
    const screen = await render(
      <Lightbox onOpenChange={changed} open picture={harbour} title="Harbour at dawn">
        <p>The story.</p>
      </Lightbox>,
    );
    await expect.element(screen.getByRole("dialog", { name: "Harbour at dawn" })).toBeVisible();
    await userEvent.keyboard("{Escape}");
    expect(changed.mock.calls.at(-1)?.[0]).toBe(false);
  });

  test("steps with a swipe across the picture and closes with a swipe down, as a phone takes them", async () => {
    const next = vi.fn<() => void>();
    const changed = vi.fn<(open: boolean) => void>();
    const screen = await render(
      <Lightbox onNext={next} onOpenChange={changed} open picture={harbour} title="Harbour, swiped">
        <p>The story.</p>
      </Lightbox>,
    );
    const dialog = screen.getByRole("dialog", { name: "Harbour, swiped" });
    await expect.element(dialog).toBeVisible();
    const stage = stageOf(dialog.element());
    swipe(stage, { x: 300, y: 200 }, { x: 60, y: 210 });
    await expect.poll(() => next.mock.calls.length).toBe(1);
    swipe(stage, { x: 200, y: 100 }, { x: 205, y: 420 });
    await expect.poll(() => changed.mock.calls.at(-1)?.[0]).toBe(false);
  });
});
