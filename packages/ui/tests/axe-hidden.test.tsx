// @vitest-environment happy-dom
/* `expectAccessible` in the Node DOM an app's tests run in without Chromium, on an element marked `hidden`: happy-dom
 * lacks the browser's rule that hides one, so axe read parallax's chart and grid tooltips, hidden and empty until the
 * pointer rests on a point or a cut cell, as shown and unnamed, and every showcase route with one failed
 * `aria-tooltip-name` in the Node DOM alone. The check reads them as a browser does, and leaves the document as it was. */

import { render } from "@testing-library/react";
import { describe, expect, test } from "vite-plus/test";

import { expectAccessible } from "#testing/axe.ts";

describe("expectAccessible in a Node DOM", () => {
  test("passes a tooltip hidden until it shows, as a browser reads it, and adds no style for good", async () => {
    const styles = document.head.querySelectorAll("style").length;
    const resting = render(
      <div>
        <button type="button" aria-describedby="tip">
          Point
        </button>
        <div id="tip" role="tooltip" hidden />
      </div>,
    );
    await expectAccessible(resting.container);
    resting.unmount();
    expect(document.head.querySelectorAll("style")).toHaveLength(styles);
  });

  test("still fails a tooltip that shows with no name", async () => {
    const shown = render(
      <div>
        <button type="button" aria-describedby="tip">
          Point
        </button>
        <div id="tip" role="tooltip" />
      </div>,
    );
    await expect(expectAccessible(shown.container)).rejects.toThrow(
      /^ERROR axe aria-tooltip-name at /u,
    );
    shown.unmount();
  });
});
