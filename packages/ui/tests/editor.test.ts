// @vitest-environment happy-dom
/* Unit tests for @basis/ui/editor Citrix VDI defaults and Ink theme helpers. */

import { describe, expect, test } from "vite-plus/test";

import { citrixEditorOptions } from "#editor/monaco.ts";
import { cssColorToHex, getActiveInkThemeName, INK_LIGHT_THEME } from "#editor/theme.ts";

describe("editor Citrix defaults and theme helpers", () => {
  test("configures Citrix VDI defaults without GPU animations or minimap", () => {
    expect(citrixEditorOptions.minimap).toStrictEqual({ enabled: false });
    expect(citrixEditorOptions.smoothScrolling).toBe(false);
    expect(citrixEditorOptions.cursorSmoothCaretAnimation).toBe("off");
    expect(citrixEditorOptions.renderWhitespace).toBe("none");
    expect(citrixEditorOptions.automaticLayout).toBe(true);
    expect(citrixEditorOptions.scrollBeyondLastLine).toBe(false);
    expect(citrixEditorOptions.fontSize).toBe(13);
  });

  test("resolves hex strings and falls back safely in non-DOM environments", () => {
    expect(cssColorToHex("#0D6396", "#000000")).toBe("#0d6396");
    expect(cssColorToHex("", "#171f2b")).toBe("#171f2b");
    expect(getActiveInkThemeName()).toBe(INK_LIGHT_THEME);
  });
});
