// @vitest-environment happy-dom
/* A drag's layouts reach a `drag` group's panels at most once a frame, the last of the frame's, and at once as the
 * drag ends: a mouse that reports more often than the screen draws lays the panels out only for what is drawn. */

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";

import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "#index.ts";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** The panel whose id is `id`, by the size it holds. */
function sizeOf(id: string): string {
  const panel = document.querySelector(`[data-panel-id="${id}"], #${id}`);
  return panel instanceof HTMLElement ? panel.style.getPropertyValue("--resizable-panel-size") : "";
}

describe("a drag in a drag group", () => {
  test("resizes the panels once a frame, with the frame's last move, and at once as it lets go", () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal("requestAnimationFrame", (draw: FrameRequestCallback) => frames.push(draw));
    vi.stubGlobal("cancelAnimationFrame", (frame: number) => {
      frames.splice(frame - 1, 1);
    });
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
      DOMRect.fromRect({ height: 100, width: 500 }),
    );
    vi.spyOn(HTMLElement.prototype, "setPointerCapture").mockReturnValue();
    render(
      <ResizablePanelGroup orientation="horizontal">
        <ResizablePanel id="trades" defaultSize={50} />
        <ResizableHandle aria-label="Resize the trades" />
        <ResizablePanel id="detail" defaultSize={50} />
      </ResizablePanelGroup>,
    );
    const handle = screen.getByRole("separator", { name: "Resize the trades" });
    const before = sizeOf("trades");
    fireEvent.pointerDown(handle, { button: 0, clientX: 500, pointerId: 1 });
    for (const clientX of [510, 520, 530, 540]) {
      fireEvent.pointerMove(handle, { clientX, pointerId: 1 });
    }
    expect(sizeOf("trades")).toBe(before);
    expect(frames).toHaveLength(1);
    act(() => {
      frames.shift()?.(0);
    });
    const framed = sizeOf("trades");
    expect(framed).not.toBe(before);
    fireEvent.pointerMove(handle, { clientX: 560, pointerId: 1 });
    fireEvent.pointerUp(handle, { clientX: 560, pointerId: 1 });
    expect(sizeOf("trades")).not.toBe(framed);
  });
});
