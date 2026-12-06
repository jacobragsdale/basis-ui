/* A drag over a list fires many events a second: the column chooser renders again only when the line under the drag
 * changes, and the field list reads its items' boxes once a drag over it, not once an event, until it scrolls. */

import "@basis/ui/styles.css";
import "@basis/parallax/styles.css";

import { Profiler } from "react";
import { afterEach, describe, expect, test, vi } from "vite-plus/test";
import { render } from "vitest-browser-react";

import { ColumnChooser } from "#grid/column-chooser.tsx";
import type { SourceField } from "#grid/fields.ts";
import { parseLayout } from "#layout/layout.ts";
import { DragList } from "#pivot/drag-list.tsx";

import { frames } from "./scroll-copy-helpers.tsx";

afterEach(() => {
  vi.restoreAllMocks();
});

const fields: readonly SourceField[] = ["desk", "book", "amount", "price", "side"].map((name) => ({
  kind: "float",
  name,
}));

/** Fires a drag event of `type` on `target`, at `y` down the viewport. */
function drag(target: Element, type: string, y = 0): void {
  target.dispatchEvent(
    new DragEvent(type, {
      bubbles: true,
      cancelable: true,
      clientY: y,
      dataTransfer: new DataTransfer(),
    }),
  );
}

describe("a drag over a list", () => {
  test("renders the column chooser again only when the line under it changes", async () => {
    let renders = 0;
    const screen = await render(
      <Profiler
        id="chooser"
        onRender={() => {
          renders += 1;
        }}
      >
        <ColumnChooser
          layout={parseLayout({ dataset: "trades" })}
          fields={fields}
          onChange={vi.fn<(layout: unknown) => void>()}
        />
      </Profiler>,
    );
    const lines = screen.getByRole("listitem").elements();
    const [first, , third] = lines;
    if (first === undefined || third === undefined) {
      throw new Error("No lines.");
    }
    drag(first, "dragstart");
    await expect.poll(() => first.getAttribute("draggable")).toBe("true");
    const before = renders;
    for (let i = 0; i < 10; i += 1) {
      drag(third, "dragover");
      // oxlint-disable-next-line eslint/no-await-in-loop -- each event is rendered before the next, as a drag's are.
      await frames();
    }
    expect(third.dataset["drop"]).toBe("true");
    expect(renders - before).toBe(1);
  });

  test("reads the field list's item boxes once, and again after a scroll", async () => {
    const screen = await render(
      <DragList
        label="Fields"
        ordered={false}
        count={fields.length}
        className="max-h-24 overflow-auto"
        dragOf={() => null}
        onDrag={vi.fn<() => void>()}
        dropping={{ accepting: true, onDrop: vi.fn<(at: number | null) => void>() }}
      >
        {() =>
          fields.map((field, index) => (
            <li key={field.name} data-index={index}>
              {field.name}
            </li>
          ))
        }
      </DragList>,
    );
    const list = screen.getByRole("list").element();
    const reads = vi.spyOn(Element.prototype, "getBoundingClientRect");
    for (let i = 0; i < 20; i += 1) {
      drag(list, "dragover", i);
    }
    expect(reads).toHaveBeenCalledTimes(fields.length);
    list.scrollTop = 10;
    list.dispatchEvent(new Event("scroll"));
    drag(list, "dragover", 5);
    expect(reads).toHaveBeenCalledTimes(2 * fields.length);
  });
});
